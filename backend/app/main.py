import logging
import secrets
from datetime import date
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import Settings
from app.models import (
    ModelMetadataResponse,
    RegionHistoryResponse,
    RegionResponse,
    RiskForecastResponse,
)
from app.repository import DataSourceUnavailable, Repository

logger = logging.getLogger(__name__)
settings = Settings.from_environment()
repository = Repository(settings)

app = FastAPI(
    title="SiagaSumut API",
    description="API data wilayah dan prakiraan risiko SiagaSumut.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type", "X-Admin-Token"],
)


@app.exception_handler(DataSourceUnavailable)
async def handle_data_source_unavailable(request: Request, error: DataSourceUnavailable):
    logger.warning("Returning 503 for %s: %s", request.url.path, error)
    return JSONResponse(status_code=503, content={"detail": str(error)})


@app.get("/health")
async def health():
    region_count = await repository.count_regions()
    if region_count != 33:
        raise HTTPException(
            status_code=503,
            detail=f"Data wilayah belum siap: diharapkan 33 baris, ditemukan {region_count}.",
        )
    return {
        "status": "ok",
        "dataSource": "supabase" if repository.is_remote else "local-profile",
        "regionCount": region_count,
        "supabaseConfigured": repository.is_remote,
    }


@app.get("/regions", response_model=list[RegionResponse])
async def list_regions():
    return await repository.list_regions()


@app.get("/regions/{code}", response_model=RegionResponse)
async def get_region(code: str):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    return region


@app.get("/regions/{code}/history", response_model=RegionHistoryResponse)
async def get_region_history(code: str):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    return repository.get_region_history(region)


@app.get("/risks", response_model=list[RiskForecastResponse])
async def list_risks(
    forecast_date: date | None = Query(default=None, alias="date"),
    hazard: Literal["flood", "landslide"] | None = None,
):
    return await repository.list_risks(forecast_date=forecast_date, hazard_type=hazard)


@app.get("/risks/{code}", response_model=list[RiskForecastResponse])
async def list_region_risks(
    code: str,
    days: int = Query(default=3, ge=1, le=7),
    hazard: Literal["flood", "landslide"] | None = None,
):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    forecasts = await repository.list_risks(hazard_type=hazard)
    return [
        item
        for item in forecasts
        if item.get("region_code", item.get("regionCode")) == code
    ][:days]


@app.get("/models/metadata", response_model=ModelMetadataResponse)
async def list_model_metadata():
    items = await repository.list_model_metadata()
    if items:
        return {"items": items, "status": "available"}
    return {
        "items": [],
        "status": "not-trained",
        "message": "Belum ada metadata model inferensi yang terdaftar.",
    }


@app.post("/admin/refresh")
async def refresh_data(x_admin_token: str | None = Header(default=None, alias="X-Admin-Token")):
    expected = settings.admin_refresh_token
    if expected is None:
        raise HTTPException(status_code=503, detail="ADMIN_REFRESH_TOKEN belum dikonfigurasi.")
    if x_admin_token is None or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(status_code=403, detail="Token admin tidak valid.")
    raise HTTPException(
        status_code=501,
        detail="Pipeline refresh belum diimplementasikan; endpoint ini belum mengubah data.",
    )
