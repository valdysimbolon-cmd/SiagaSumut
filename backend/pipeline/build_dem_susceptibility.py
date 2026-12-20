from __future__ import annotations

import concurrent.futures
import hashlib
import json
import math
import os
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.merge import merge
from rasterio.warp import Resampling, calculate_default_transform, reproject, transform_geom
from shapely.geometry import box, mapping, shape

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BOUNDARIES_PATH = PROJECT_ROOT / 'public' / 'data' / 'sumut-kabkota.geojson'
RAW_TILE_DIRECTORY = PROJECT_ROOT / 'backend' / 'data' / 'dem' / 'raw'
OUTPUT_PATH = PROJECT_ROOT / 'backend' / 'data' / 'processed' / 'dem-susceptibility-glo30.json'
S3_BASE_URL = 'https://copernicus-dem-30m.s3.amazonaws.com'
TARGET_CRS = 'EPSG:32647'
TARGET_RESOLUTION_M = 30.0
LOW_ELEVATION_THRESHOLD_M = 10.0
LOW_SLOPE_THRESHOLD_DEG = 5.0
MERGE_NODATA = -9999.0
DOWNLOAD_WORKERS = 4
DOWNLOAD_CHUNK_BYTES = 1024 * 1024


def load_regions(path: Path = BOUNDARIES_PATH) -> list[dict]:
    geojson = json.loads(path.read_text(encoding='utf-8'))
    features = geojson.get('features')
    if not isinstance(features, list) or len(features) != 33:
        raise ValueError(f'Expected 33 GeoJSON features; found {len(features) if features else 0}')

    regions = []
    seen_codes = set()
    for feature in features:
        properties = feature.get('properties') or {}
        code = str(properties.get('CC_2', '')).strip()
        if not code or code in seen_codes:
            raise ValueError(f'Missing or duplicate BPS CC_2 code: {code or "(empty)"}')
        seen_codes.add(code)
        geometry = shape(feature.get('geometry'))
        if geometry.is_empty or not geometry.is_valid:
            raise ValueError(f'Invalid or empty boundary geometry for BPS code {code}')
        regions.append({
            'code': code,
            'name': str(properties.get('NAME_2', code)),
            'geometry': geometry,
        })
    return sorted(regions, key=lambda region: region['code'])


def format_tile_name(latitude_index: int, longitude_index: int) -> str:
    latitude_tag = f'S{abs(latitude_index):02d}' if latitude_index < 0 else f'N{latitude_index:02d}'
    longitude_tag = f'W{abs(longitude_index):03d}' if longitude_index < 0 else f'E{longitude_index:03d}'
    return f'Copernicus_DSM_COG_10_{latitude_tag}_00_{longitude_tag}_00_DEM'


def intersecting_tiles(regions: list[dict]) -> tuple[tuple[float, float, float, float], list[dict]]:
    bounds = (
        min(region['geometry'].bounds[0] for region in regions),
        min(region['geometry'].bounds[1] for region in regions),
        max(region['geometry'].bounds[2] for region in regions),
        max(region['geometry'].bounds[3] for region in regions),
    )
    tile_specs = []
    for latitude_index in range(math.floor(bounds[1]), math.floor(bounds[3]) + 1):
        for longitude_index in range(math.floor(bounds[0]), math.floor(bounds[2]) + 1):
            tile_bounds = box(
                longitude_index,
                latitude_index,
                longitude_index + 1,
                latitude_index + 1,
            )
            region_codes = sorted(
                region['code']
                for region in regions
                if region['geometry'].intersection(tile_bounds).area > 0
            )
            if not region_codes:
                continue
            name = format_tile_name(latitude_index, longitude_index)
            tile_specs.append({
                'name': name,
                'url': f'{S3_BASE_URL}/{name}/{name}.tif',
                'bounds': (longitude_index, latitude_index, longitude_index + 1, latitude_index + 1),
                'regionCodes': region_codes,
            })
    return bounds, sorted(tile_specs, key=lambda tile: tile['name'])


def bbox_candidate_count(bounds: tuple[float, float, float, float]) -> int:
    longitude_count = math.floor(bounds[2]) - math.floor(bounds[0]) + 1
    latitude_count = math.floor(bounds[3]) - math.floor(bounds[1]) + 1
    return longitude_count * latitude_count


def check_tile_availability(tile: dict) -> dict:
    request = Request(tile['url'], method='HEAD', headers={'User-Agent': 'SiagaSumut DEM preparation'})
    try:
        with urlopen(request, timeout=60) as response:
            if response.status != 200:
                raise RuntimeError(f'{tile["name"]}: unexpected HTTP status {response.status}')
            content_length = response.headers.get('Content-Length')
            return {
                **tile,
                'httpStatus': response.status,
                'expectedBytes': int(content_length) if content_length else None,
            }
    except HTTPError as error:
        if error.code == 404:
            return {**tile, 'httpStatus': 404, 'expectedBytes': None}
        raise RuntimeError(f'{tile["name"]}: HTTP {error.code} while checking public S3 object') from error
    except URLError as error:
        raise RuntimeError(f'{tile["name"]}: could not check public S3 object: {error.reason}') from error


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as source:
        while chunk := source.read(DOWNLOAD_CHUNK_BYTES):
            digest.update(chunk)
    return digest.hexdigest()


def download_tile(tile: dict) -> dict:
    destination = RAW_TILE_DIRECTORY / f'{tile["name"]}.tif'
    expected_bytes = tile['expectedBytes']
    if destination.exists() and expected_bytes and destination.stat().st_size == expected_bytes:
        return {
            **tile,
            'localPath': destination,
            'sizeBytes': destination.stat().st_size,
            'sha256': sha256_file(destination),
            'reusedLocalCopy': True,
        }

    temporary_path = destination.with_suffix('.tif.part')
    digest = hashlib.sha256()
    downloaded_bytes = 0
    request = Request(tile['url'], headers={'User-Agent': 'SiagaSumut DEM preparation'})
    try:
        with urlopen(request, timeout=180) as response, temporary_path.open('wb') as output:
            if response.status != 200:
                raise RuntimeError(f'{tile["name"]}: unexpected HTTP status {response.status}')
            while chunk := response.read(DOWNLOAD_CHUNK_BYTES):
                output.write(chunk)
                digest.update(chunk)
                downloaded_bytes += len(chunk)
    except (HTTPError, URLError) as error:
        if temporary_path.exists():
            temporary_path.unlink()
        raise RuntimeError(f'{tile["name"]}: download failed: {error}') from error
    except OSError:
        if temporary_path.exists():
            temporary_path.unlink()
        raise

    if expected_bytes and downloaded_bytes != expected_bytes:
        temporary_path.unlink()
        raise RuntimeError(
            f'{tile["name"]}: downloaded {downloaded_bytes} bytes; expected {expected_bytes}',
        )
    os.replace(temporary_path, destination)
    return {
        **tile,
        'localPath': destination,
        'sizeBytes': downloaded_bytes,
        'sha256': digest.hexdigest(),
        'reusedLocalCopy': False,
    }


def slope_degrees(dem: np.ndarray, pixel_width_m: float, pixel_height_m: float) -> np.ndarray:
    valid_dem = np.isfinite(dem)
    slopes = np.full(dem.shape, np.nan, dtype=np.float32)
    if dem.shape[0] < 3 or dem.shape[1] < 3:
        return slopes

    center_valid = valid_dem[1:-1, 1:-1]
    neighbors_valid = (
        valid_dem[:-2, 1:-1]
        & valid_dem[2:, 1:-1]
        & valid_dem[1:-1, :-2]
        & valid_dem[1:-1, 2:]
    )
    valid = center_valid & neighbors_valid
    dz_dy = (dem[2:, 1:-1] - dem[:-2, 1:-1]) / (2 * pixel_height_m)
    dz_dx = (dem[1:-1, 2:] - dem[1:-1, :-2]) / (2 * pixel_width_m)
    interior = np.degrees(np.arctan(np.hypot(dz_dx, dz_dy)))
    slopes[1:-1, 1:-1][valid] = interior[valid]
    return slopes


def susceptibility_scores(
    low_elevation_percent: float,
    slope_over_15_percent: float,
    slope_over_25_percent: float,
) -> tuple[float, float]:
    landslide_score = (
        0.5 * (slope_over_15_percent - slope_over_25_percent)
        + slope_over_25_percent
    )
    return (
        float(np.clip(low_elevation_percent, 0, 100)),
        float(np.clip(landslide_score, 0, 100)),
    )


def round_value(value: float, digits: int = 2) -> float:
    return round(float(value), digits)


def regional_statistics(region: dict, tile_sources: list[tuple[dict, rasterio.io.DatasetReader]]) -> dict:
    if not tile_sources:
        raise ValueError(f'No available DEM tile intersects BPS code {region["code"]}')

    first_source = tile_sources[0][1]
    if first_source.crs is None or first_source.crs.to_epsg() != 4326:
        raise ValueError(f'{tile_sources[0][0]["name"]}: expected a geographic EPSG:4326 raster')

    for tile, source in tile_sources:
        if source.count != 1 or source.crs != first_source.crs:
            raise ValueError(f'{tile["name"]}: incompatible band count or CRS')
        if source.nodata != first_source.nodata or not np.allclose(source.res, first_source.res):
            raise ValueError(f'{tile["name"]}: incompatible nodata value or pixel resolution')

    min_x, min_y, max_x, max_y = region['geometry'].bounds
    pixel_padding = max(abs(first_source.res[0]), abs(first_source.res[1])) * 2
    source_bounds = (
        min_x - pixel_padding,
        min_y - pixel_padding,
        max_x + pixel_padding,
        max_y + pixel_padding,
    )
    mosaic, source_transform = merge(
        [source for _, source in tile_sources],
        bounds=source_bounds,
        res=first_source.res,
        nodata=MERGE_NODATA,
        dtype='float32',
        method='first',
        target_aligned_pixels=True,
    )
    source_array = mosaic[0]
    source_height, source_width = source_array.shape
    destination_transform, destination_width, destination_height = calculate_default_transform(
        first_source.crs,
        TARGET_CRS,
        source_width,
        source_height,
        *rasterio.transform.array_bounds(source_height, source_width, source_transform),
        resolution=TARGET_RESOLUTION_M,
    )
    dem = np.full((destination_height, destination_width), np.nan, dtype=np.float32)
    reproject(
        source=source_array,
        destination=dem,
        src_transform=source_transform,
        src_crs=first_source.crs,
        src_nodata=MERGE_NODATA,
        dst_transform=destination_transform,
        dst_crs=TARGET_CRS,
        dst_nodata=np.nan,
        resampling=Resampling.bilinear,
        init_dest_nodata=True,
    )

    projected_geometry = transform_geom(
        first_source.crs,
        TARGET_CRS,
        mapping(region['geometry']),
        precision=-1,
    )
    region_mask = geometry_mask(
        [projected_geometry],
        out_shape=dem.shape,
        transform=destination_transform,
        invert=True,
        all_touched=False,
    )
    valid_dem_mask = region_mask & np.isfinite(dem)
    valid_dem_count = int(np.count_nonzero(valid_dem_mask))
    region_pixel_count = int(np.count_nonzero(region_mask))
    if valid_dem_count == 0 or region_pixel_count == 0:
        raise ValueError(f'No valid DEM pixels inside BPS code {region["code"]}')

    slopes = slope_degrees(
        dem,
        abs(destination_transform.a),
        abs(destination_transform.e),
    )
    valid_slope_mask = region_mask & np.isfinite(slopes)
    valid_slope_count = int(np.count_nonzero(valid_slope_mask))
    if valid_slope_count == 0:
        raise ValueError(f'No valid slope pixels inside BPS code {region["code"]}')

    elevations = dem[valid_dem_mask]
    region_slopes = slopes[valid_slope_mask]
    low_elevation_percent = 100 * np.count_nonzero(
        elevations <= LOW_ELEVATION_THRESHOLD_M,
    ) / valid_dem_count
    flat_area_percent = 100 * np.count_nonzero(
        region_slopes <= LOW_SLOPE_THRESHOLD_DEG,
    ) / valid_slope_count
    slope_over_15_percent = 100 * np.count_nonzero(region_slopes > 15) / valid_slope_count
    slope_over_25_percent = 100 * np.count_nonzero(region_slopes > 25) / valid_slope_count
    flood_score, landslide_score = susceptibility_scores(
        low_elevation_percent,
        slope_over_15_percent,
        slope_over_25_percent,
    )

    return {
        'code': region['code'],
        'name': region['name'],
        'crs': TARGET_CRS,
        'targetResolutionM': TARGET_RESOLUTION_M,
        'elevationMeanM': round_value(np.mean(elevations)),
        'elevationMedianM': round_value(np.median(elevations)),
        'elevationMinimumM': round_value(np.min(elevations)),
        'elevationMaximumM': round_value(np.max(elevations)),
        'lowElevationThresholdM': LOW_ELEVATION_THRESHOLD_M,
        'lowElevationAreaPercent': round_value(low_elevation_percent, 4),
        'flatSlopeThresholdDeg': LOW_SLOPE_THRESHOLD_DEG,
        'flatAreaPercent': round_value(flat_area_percent, 4),
        'slopeMeanDeg': round_value(np.mean(region_slopes)),
        'slopeMedianDeg': round_value(np.median(region_slopes)),
        'slopeOver15AreaPercent': round_value(slope_over_15_percent, 4),
        'slopeOver25AreaPercent': round_value(slope_over_25_percent, 4),
        'floodSusceptibility': round_value(flood_score, 4),
        'landslideSusceptibility': round_value(landslide_score, 4),
        'validElevationPixels': valid_dem_count,
        'validSlopePixels': valid_slope_count,
        'validDemCoveragePercent': round_value(100 * valid_dem_count / region_pixel_count, 4),
        'validSlopeCoveragePercent': round_value(100 * valid_slope_count / region_pixel_count, 4),
        'tiles': sorted(tile['name'] for tile, _ in tile_sources),
    }


def main() -> None:
    regions = load_regions()
    bounds, candidates = intersecting_tiles(regions)
    bbox_candidate_grid_count = bbox_candidate_count(bounds)
    print(f'GeoJSON has {len(regions)} unique regions; bbox={bounds}.')
    print(
        f'{bbox_candidate_grid_count} bbox tile candidates are reduced to '
        f'{len(candidates)} tiles intersecting region polygons.',
    )

    RAW_TILE_DIRECTORY.mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=DOWNLOAD_WORKERS) as executor:
        tile_statuses = sorted(
            executor.map(check_tile_availability, candidates),
            key=lambda tile: tile['name'],
        )

    missing_tiles = [tile for tile in tile_statuses if tile['httpStatus'] == 404]
    available_tiles = [tile for tile in tile_statuses if tile['httpStatus'] == 200]
    for tile in missing_tiles:
        print(f'Skipping unavailable tile (HTTP 404): {tile["name"]}')
    if not available_tiles:
        raise RuntimeError('No intersecting GLO-30 tiles are available from the public bucket.')

    with concurrent.futures.ThreadPoolExecutor(max_workers=DOWNLOAD_WORKERS) as executor:
        downloaded_tiles = sorted(
            executor.map(download_tile, available_tiles),
            key=lambda tile: tile['name'],
        )

    tile_sources = []
    with ExitStack() as stack:
        for tile in downloaded_tiles:
            source = stack.enter_context(rasterio.open(tile['localPath']))
            tile_sources.append((tile, source))

        first_source = tile_sources[0][1]
        source_raster_metadata = {
            'pixelResolutionDegrees': list(first_source.res),
            'sizePixels': [first_source.width, first_source.height],
            'dataType': first_source.dtypes[0],
            'nodata': first_source.nodata,
            'processingNodata': MERGE_NODATA,
        }
        results = []
        for region in regions:
            region_sources = [
                (tile, source)
                for tile, source in tile_sources
                if region['code'] in tile['regionCodes']
            ]
            result = regional_statistics(region, region_sources)
            results.append(result)
            print(
                f'{result["code"]} {result["name"]}: '
                f'elev median={result["elevationMedianM"]}m, '
                f'slope median={result["slopeMedianDeg"]}deg, '
                f'coverage={result["validDemCoveragePercent"]}%',
            )

    if len(results) != 33 or len({result['code'] for result in results}) != 33:
        raise RuntimeError('Expected exactly 33 unique BPS region results.')
    required_outputs = (
        'elevationMeanM',
        'elevationMedianM',
        'elevationMinimumM',
        'elevationMaximumM',
        'lowElevationAreaPercent',
        'slopeMeanDeg',
        'slopeMedianDeg',
        'slopeOver15AreaPercent',
        'slopeOver25AreaPercent',
        'floodSusceptibility',
        'landslideSusceptibility',
    )
    for result in results:
        for field in required_outputs:
            if result[field] is None or not math.isfinite(result[field]):
                raise RuntimeError(f'{result["code"]}: missing or non-finite result for {field}')

    total_bytes = sum(tile['sizeBytes'] for tile in downloaded_tiles)
    output = {
        'schemaVersion': 1,
        'source': 'Copernicus DEM GLO-30 Public, Copernicus DEM 2021 release, AWS Open Data S3 COG tiles',
        'sourceUrl': 'https://copernicus-dem-30m.s3.amazonaws.com/',
        'awsOpenDataRegistry': 'https://registry.opendata.aws/copernicus-dem/',
        'accessedAtUtc': datetime.now(timezone.utc).isoformat(),
        'license': 'Free for the general public under the Copernicus DEM licence; see docs/SUMBER_DATA.md.',
        'verticalDatum': 'EGM2008',
        'nominalResolution': 'GLO-30 (~1 arc-second, approximately 30 m).',
        'sourceRasterMetadata': source_raster_metadata,
        'sourceCrs': 'EPSG:4326',
        'processingCrs': TARGET_CRS,
        'targetResolutionM': TARGET_RESOLUTION_M,
        'slopeMethod': 'Central-difference gradient on the reprojected elevation raster; slope = atan(sqrt(dz/dx^2 + dz/dy^2)) in degrees.',
        'susceptibilityMethod': {
            'interpretation': 'DEM-only screening indices; not calibrated flood or landslide probabilities.',
            'floodSusceptibility': f'Percent of valid DEM pixels at or below {LOW_ELEVATION_THRESHOLD_M:g} m elevation.',
            'landslideSusceptibility': '0.5 * percent area with slope >15 and <=25 degrees + percent area with slope >25 degrees.',
        },
        'tiles': {
            'candidateGridCount': bbox_candidate_grid_count,
            'intersectingTileCount': len(candidates),
            'downloadedCount': len(downloaded_tiles),
            'totalDownloadedBytes': total_bytes,
            'downloaded': [
                {
                    'name': tile['name'],
                    'url': tile['url'],
                    'sizeBytes': tile['sizeBytes'],
                    'sha256': tile['sha256'],
                    'regionCodes': tile['regionCodes'],
                    'reusedLocalCopy': tile['reusedLocalCopy'],
                }
                for tile in downloaded_tiles
            ],
            'unavailable404': [tile['name'] for tile in missing_tiles],
        },
        'coverageNotes': [
            'Zonal percentages use valid DEM/slope pixels inside each projected polygon; coverage percentages are measured against rasterized polygon pixels.',
            'Unavailable tiles are recorded; raster pixels with no source tile are excluded via a processing nodata sentinel.',
            'The source tiles have no nodata metadata; source values including zero are kept. No separate land/water mask is applied.',
        ],
        'regions': results,
    }
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(f'{json.dumps(output, indent=2)}\n', encoding='utf-8')
    print(f'Downloaded/reused {len(downloaded_tiles)} tiles ({total_bytes:,} bytes).')
    print(f'Wrote 33 regional results to {OUTPUT_PATH}.')


if __name__ == '__main__':
    main()
