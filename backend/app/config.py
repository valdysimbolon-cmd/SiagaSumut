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

        return cls(
            supabase_url=url or None,
            supabase_anon_key=key or None,
            supabase_service_role_key=service_role_key or None,
            admin_refresh_token=os.getenv("ADMIN_REFRESH_TOKEN", "").strip() or None,
            cors_origins=origins,
        )
