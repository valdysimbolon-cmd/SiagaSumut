import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    supabase_url: str | None
    supabase_anon_key: str | None
    supabase_service_role_key: str | None
    admin_refresh_token: str | None
    cors_origins: tuple[str, ...]
    llm_provider: str = "none"
    llm_api_key: str | None = None
    llm_model: str = ""
    llm_timeout_seconds: float = 12.0
    llm_min_interval_seconds: float = 1.0

    @classmethod
    def from_environment(cls) -> "Settings":
        url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
        key = os.getenv("SUPABASE_ANON_KEY", "").strip()
        service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        if bool(url) != bool(key):
            raise ValueError("Set both SUPABASE_URL and SUPABASE_ANON_KEY, or leave both empty.")
        if service_role_key and (
            service_role_key == key or service_role_key.startswith("sb_publishable_")
        ):
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY must be a secret key, not a publishable key.")

        origins = tuple(
            origin.strip().rstrip("/")
            for origin in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if origin.strip()
        )
        if not origins or "*" in origins:
            raise ValueError("CORS_ORIGINS must contain explicit origins and cannot include '*'.")

        llm_provider = os.getenv("LLM_PROVIDER", "none").strip().lower()
        if llm_provider not in {"none", "groq", "gemini"}:
            raise ValueError("LLM_PROVIDER must be one of: none, groq, gemini.")
        llm_api_key = (
            os.getenv("GROQ_API_KEY", "").strip()
            if llm_provider == "groq"
            else os.getenv("GEMINI_API_KEY", "").strip()
            if llm_provider == "gemini"
            else None
        )
        llm_model = os.getenv("LLM_MODEL", "").strip()
        if not llm_model:
            llm_model = (
                "llama-3.3-70b-versatile" if llm_provider == "groq"
                else "gemini-2.0-flash" if llm_provider == "gemini"
                else ""
            )
        try:
            llm_timeout_seconds = float(os.getenv("LLM_TIMEOUT_SECONDS", "12"))
        except ValueError as error:
            raise ValueError("LLM_TIMEOUT_SECONDS must be a number.") from error
        if llm_timeout_seconds <= 0 or llm_timeout_seconds > 60:
            raise ValueError("LLM_TIMEOUT_SECONDS must be between 0 and 60.")
        try:
            llm_min_interval_seconds = float(os.getenv("LLM_MIN_INTERVAL_SECONDS", "1"))
        except ValueError as error:
            raise ValueError("LLM_MIN_INTERVAL_SECONDS must be a number.") from error
        if llm_min_interval_seconds < 0 or llm_min_interval_seconds > 60:
            raise ValueError("LLM_MIN_INTERVAL_SECONDS must be between 0 and 60.")
        if llm_provider != "none" and not llm_api_key:
            raise ValueError(f"{llm_provider.upper()}_API_KEY is required when LLM_PROVIDER={llm_provider}.")

        return cls(
            supabase_url=url or None,
            supabase_anon_key=key or None,
            supabase_service_role_key=service_role_key or None,
            admin_refresh_token=os.getenv("ADMIN_REFRESH_TOKEN", "").strip() or None,
            cors_origins=origins,
            llm_provider=llm_provider,
            llm_api_key=llm_api_key,
            llm_model=llm_model,
            llm_timeout_seconds=llm_timeout_seconds,
            llm_min_interval_seconds=llm_min_interval_seconds,
        )
