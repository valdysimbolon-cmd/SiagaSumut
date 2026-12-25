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


class AssistantChatTurn(ApiModel):
    role: Literal["user", "assistant"]
    content: str


class AssistantChatRequest(ApiModel):
    question: str
    history: list[AssistantChatTurn] = Field(default_factory=list)


class AssistantChatRegion(ApiModel):
    code: str
    name: str
    matched_place: str | None = None
    place_level: Literal["kabupaten_kota", "kecamatan", "desa"] | None = None
    parent_code: str | None = None
    parent_name: str | None = None


class AssistantChatReference(ApiModel):
    label: str
    href: str


class AssistantChartPoint(ApiModel):
    date: date
    score: float | None = None
    rainfall_mm: float | None = None


class AssistantChartSeries(ApiModel):
    label: str
    unit: str
    data_status: Literal["live", "fallback", "partial", "simulation", "error"]
    points: list[AssistantChartPoint]


class AssistantRiskFact(ApiModel):
    region_code: str
    region_name: str
    administrative_scope: str
    hazard_type: Literal["flood", "landslide"]
    forecast_date: date
    score: float | None = None
    level: str | None = None
    rainfall_mm: float | None = None
    rainfall_3d_mm: float | None = None
    rainfall_7d_mm: float | None = None
    main_factors: list[str] = Field(default_factory=list)
    weather_source: str | None = None
    data_status: Literal["live", "fallback", "partial", "simulation", "error"]
    generated_at: datetime | None = None


class AssistantRegionRainfallRanking(ApiModel):
    region_code: str
    region_name: str
    rainfall_3d_mm: float = Field(ge=0)
    rainfall_7d_mm: float | None = Field(default=None, ge=0)
    flood_score: float | None = Field(default=None, ge=0, le=100)
    flood_level: str | None = None
    landslide_score: float | None = Field(default=None, ge=0, le=100)
    landslide_level: str | None = None


class AssistantChatResponse(ApiModel):
    answer: str
    status: Literal["answered", "clarification", "too_long", "rate_limited", "unavailable"]
    region: AssistantChatRegion | None = None
    regions: list[AssistantChatRegion] = Field(default_factory=list)
    candidates: list[AssistantChatRegion] = Field(default_factory=list)
    hazards: list[Literal["flood", "landslide"]] = Field(default_factory=list)
    data_status: Literal["live", "fallback", "partial", "simulation", "error"] | None = None
    generated_at: datetime | None = None
    answer_source: Literal["gemini", "unavailable"]
    risk_facts: list[AssistantRiskFact] = Field(default_factory=list)
    table_data: list[AssistantRiskFact] = Field(default_factory=list)
    region_ranking: list[AssistantRegionRainfallRanking] = Field(default_factory=list)
    references: list[AssistantChatReference] = Field(default_factory=list)
    chart_data: list[AssistantChartSeries] = Field(default_factory=list)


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


class BrowserPushKeys(ApiModel):
    p256dh: str = Field(min_length=80, max_length=128)
    auth: str = Field(min_length=16, max_length=32)


class BrowserPushSubscription(ApiModel):
    endpoint: str = Field(min_length=1, max_length=2048)
    keys: BrowserPushKeys


class PushSubscriptionCreate(ApiModel):
    subscription: BrowserPushSubscription
    region_codes: list[str] = Field(min_length=1, max_length=33)


class PushSubscriptionDelete(ApiModel):
    subscription: BrowserPushSubscription


class PushSubscriptionResponse(ApiModel):
    subscription_id: str
    region_codes: list[str]


class PushTestRequest(ApiModel):
    # Subscription opsional: tanpa subscription, uji dikirim ke semua
    # subscription tersimpan yang memantau region_code.
    subscription: BrowserPushSubscription | None = None
    region_code: str = Field(pattern=r"^\d{4}$")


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


class CitizenReportResponse(ApiModel):
    id: str
    region_code: str
    region_name: str | None = None
    district_name: str | None = None
    village_name: str | None = None
    location_precision: Literal["exact", "approximate"] = "approximate"
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    hazard_type: Literal["flood", "landslide"]
    occurred_at: datetime
    description: str
    photo_url: str | None = None
    photo_available: bool = False
    created_at: datetime
