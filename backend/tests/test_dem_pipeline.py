import math
import unittest
from pathlib import Path

import numpy as np
from rasterio.io import MemoryFile
from rasterio.merge import merge
from rasterio.transform import from_origin
from shapely.geometry import box

from backend.pipeline.build_dem_susceptibility import (
    format_tile_name,
    bbox_candidate_count,
    intersecting_tiles,
    load_regions,
    slope_degrees,
    susceptibility_scores,
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]


class TileSelectionTests(unittest.TestCase):
    def test_tile_names_encode_south_latitudes_and_east_longitudes(self):
        self.assertEqual(
            format_tile_name(-1, 97),
            'Copernicus_DSM_COG_10_S01_00_E097_00_DEM',
        )
        self.assertEqual(
            format_tile_name(4, 100),
            'Copernicus_DSM_COG_10_N04_00_E100_00_DEM',
        )

    def test_tile_selection_uses_polygon_intersection(self):
        regions = [
            {'code': '1201', 'geometry': box(97.1, -0.6, 97.9, -0.2)},
            {'code': '1202', 'geometry': box(98.1, 0.1, 98.9, 0.9)},
        ]
        bounds, tiles = intersecting_tiles(regions)
        self.assertEqual(bounds, (97.1, -0.6, 98.9, 0.9))
        self.assertEqual(
            [tile['name'] for tile in tiles],
            [
                'Copernicus_DSM_COG_10_N00_00_E098_00_DEM',
                'Copernicus_DSM_COG_10_S01_00_E097_00_DEM',
            ],
        )
        self.assertEqual(tiles[0]['regionCodes'], ['1202'])
        self.assertEqual(tiles[1]['regionCodes'], ['1201'])

    def test_project_geojson_selects_the_expected_intersecting_tiles(self):
        regions = load_regions()
        bounds, tiles = intersecting_tiles(regions)
        bbox_candidates = (
            (math.floor(bounds[0]), math.floor(bounds[1])),
            (math.floor(bounds[2]), math.floor(bounds[3])),
        )
        self.assertEqual(len(regions), 33)
        self.assertEqual(bbox_candidate_count(bounds), 24)
        self.assertEqual(len(tiles), 18)
        self.assertEqual(bbox_candidates, ((97, -1), (100, 4)))
        self.assertIn('Copernicus_DSM_COG_10_S01_00_E097_00_DEM', [tile['name'] for tile in tiles])


class TerrainMetricTests(unittest.TestCase):
    def test_slope_uses_metric_pixel_spacing_and_returns_degrees(self):
        rows, columns = np.mgrid[0:7, 0:7]
        dem = (rows * 6.0 + columns * 3.0).astype(np.float32)
        result = slope_degrees(dem, pixel_width_m=30, pixel_height_m=30)
        expected = math.degrees(math.atan(math.hypot(3 / 30, 6 / 30)))
        self.assertAlmostEqual(float(result[3, 3]), expected, places=5)
        self.assertTrue(np.isnan(result[0, 0]))

    def test_nodata_neighbors_are_excluded_from_slope(self):
        dem = np.full((5, 5), 100.0, dtype=np.float32)
        dem[2, 2] = np.nan
        result = slope_degrees(dem, pixel_width_m=30, pixel_height_m=30)
        self.assertTrue(np.isnan(result[1, 2]))
        self.assertTrue(np.isnan(result[2, 2]))
        self.assertAlmostEqual(float(result[1, 1]), 0.0, places=5)

    def test_merge_sentinel_does_not_turn_source_zeroes_into_nodata(self):
        data = np.zeros((4, 4), dtype=np.float32)
        data[1, 1] = 5
        with MemoryFile() as memory_file:
            with memory_file.open(
                driver='GTiff',
                height=4,
                width=4,
                count=1,
                dtype='float32',
                crs='EPSG:4326',
                transform=from_origin(0, 4, 1, 1),
            ) as destination:
                destination.write(data, 1)
            with memory_file.open() as source:
                merged, _ = merge(
                    [source],
                    bounds=(0, 0, 5, 4),
                    nodata=-9999,
                    dtype='float32',
                    target_aligned_pixels=True,
                )
        self.assertEqual(int(np.count_nonzero(merged == -9999)), 4)
        self.assertEqual(int(np.count_nonzero(merged == 0)), 15)

    def test_susceptibility_indices_are_bounded_and_use_documented_classes(self):
        flood, landslide = susceptibility_scores(25, 40, 10)
        self.assertEqual(flood, 25)
        self.assertEqual(landslide, 25)
        self.assertEqual(susceptibility_scores(120, 110, 90), (100, 100))


if __name__ == '__main__':
    unittest.main()
