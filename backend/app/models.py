from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


def to_camel(value: str) -> str:
    first, *rest = value.split("_")
    return first + "".join(part.capitalize() for part in rest)


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class RegionResponse(ApiModel):
    code: str
    name: str
    type: str
    latitude: float
    longitude: float
    flood_susceptibility: float
    landslide_susceptibility: float
    dem: dict[str, float]
    dibi_history: dict[str, Any]


class DibiEventResponse(ApiModel):
    id: str
    region_code: str
    region_name: str
    date: date
    source_date_time: str
    year: int
    hazard_type: Literal["flood", "landslide"]
    reported_event_count: float


class RegionHistoryResponse(ApiModel):
    region_code: str
    region_name: str
    source: str
    source_url: str
    attribution: str
    license_name: str
    license_url: str
    period: dict[str, Any]
    record_count: int
    limitations: list[str]
    events: list[DibiEventResponse]


class RiskForecastResponse(ApiModel):
    region_code: str
    region_name: str | None = None
    forecast_date: date
    hazard_type: Literal["flood", "landslide"]
    score: float
    level: str
    formula_score: float
    ml_score: float | None = None
    rainfall_mm: float | None = None
    rainfall_3d_mm: float | None = None
    rainfall_7d_mm: float | None = None
    rain_probability_max: float | None = None
    weather_source: str | None = None
    main_factors: list[str]
    explanation: str
    actions: list[str]
    data_status: Literal["live", "fallback", "simulation"]
    explanation_source: str
    model_version: str
    generated_at: datetime


class ModelMetadataItem(ApiModel):
    model_version: str
    model_name: str
    model_type: str
    status: str
    training_period_start: date | None = None
    training_period_end: date | None = None
    metrics: dict[str, Any]
    created_at: datetime


class ModelMetadataResponse(ApiModel):
    items: list[ModelMetadataItem]
    status: Literal["available", "not-trained"]
    message: str | None = None


class NotificationSubscriptionCreate(ApiModel):
    region_code: str = Field(pattern=r"^\d{4}$")
    hazard_type: Literal["flood", "landslide"]
    threshold: Literal["Tinggi", "Sangat Tinggi"]
    channel: Literal["telegram", "whatsapp"]
    consent: Literal[True]


class NotificationSubscriptionUpdate(ApiModel):
    region_code: str = Field(pattern=r"^\d{4}$")
    hazard_type: Literal["flood", "landslide"]
    threshold: Literal["Tinggi", "Sangat Tinggi"]
    consent: Literal[True]


class NotificationSubscriptionResponse(ApiModel):
    id: str
    region_code: str
    hazard_type: Literal["flood", "landslide"]
    threshold: Literal["Tinggi", "Sangat Tinggi"]
    channel: Literal["telegram", "whatsapp"]
    status: Literal["pending", "active", "unsubscribed"]
    consent_at: datetime


class NotificationSubscriptionCreated(ApiModel):
    subscription: NotificationSubscriptionResponse
    management_token: str
    activation_url: str
    link_expires_at: datetime


class CitizenReportCreate(ApiModel):
    region_code: str = Field(pattern=r"^\d{4}$")
    hazard_type: Literal["flood", "landslide"]
    occurred_at: datetime
    description: str = Field(min_length=10, max_length=1000)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    photo_url: str | None = Field(default=None, max_length=2048)


class CitizenReportResponse(ApiModel):
    id: str
    region_code: str
    region_name: str | None = None
    hazard_type: Literal["flood", "landslide"]
    occurred_at: datetime
    description: str
    latitude: float
    longitude: float
    photo_url: str | None = None
    status: Literal["pending", "approved", "rejected", "needs_revision"]
    moderation_reason: str | None = None
    moderated_at: datetime | None = None
    created_at: datetime


class CitizenReportModeration(ApiModel):
    status: Literal["approved", "rejected", "needs_revision"]
    reason: str = Field(min_length=3, max_length=500)
