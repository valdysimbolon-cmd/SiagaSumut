import base64
import hmac
import os
import re
from dataclasses import dataclass, field
from urllib.parse import urlparse

from dotenv import load_dotenv

load_dotenv()


def _decode_vapid_key(value: str, expected_length: int, name: str) -> bytes:
    if not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", value):
        raise ValueError(f"{name} must be URL-safe base64.")
    try:
        decoded = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except ValueError as error:
        raise ValueError(f"{name} must be URL-safe base64.") from error
    if len(decoded) != expected_length:
        raise ValueError(f"{name} has an invalid length.")
    return decoded


@dataclass(frozen=True)
class Settings:
    supabase_url: str | None
    supabase_anon_key: str | None
    supabase_service_role_key: str | None
    cors_origins: tuple[str, ...]
    llm_provider: str = "none"
    llm_api_key: str | None = field(default=None, repr=False)
    groq_api_key: str | None = field(default=None, repr=False)
    llm_model: str = ""
    llm_fallback_model: str = ""
    llm_timeout_seconds: float = 25.0
    llm_min_interval_seconds: float = 1.0
    # Penjelasan LLM per record pipeline MATI secara bawaan: sampai 198
    # panggilan per refresh menghabiskan kuota (429) dan memperlambat
    # refresh. Chatbot tidak terpengaruh; ia tetap Gemini-first.
    llm_explanations_enabled: bool = False
    llm_explanations_max_calls: int = 30
    notification_app_url: str = "http://localhost:5173"
    notification_min_interval_seconds: float = 1.0
    vapid_public_key: str | None = None
    vapid_private_key: str | None = field(default=None, repr=False)
    vapid_subject: str | None = None
    push_notifications_enabled: bool = False
    push_subscription_store: str = "supabase"
    refresh_internal_key: str | None = field(default=None, repr=False)
    refresh_scheduler_enabled: bool = False
    refresh_interval_hours: float = 3.0
    refresh_interval_seconds: float | None = None
    push_test_secret: str | None = field(default=None, repr=False)

    @property
    def vapid_is_configured(self) -> bool:
        return bool(self.vapid_public_key and self.vapid_private_key and self.vapid_subject)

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
                else "gemini-3.8-flash" if llm_provider == "gemini"
                else ""
            )
        if llm_provider == "gemini" and llm_model == "gemini-2.0-flash":
            llm_model = "gemini-3.8-flash"
        llm_fallback_model = os.getenv("LLM_FALLBACK_MODEL", "").strip()
        if llm_provider == "gemini" and llm_fallback_model == "gemini-2.0-flash":
            llm_fallback_model = ""
        if llm_provider == "gemini" and not llm_fallback_model:
            # Pasangan model yang terbukti hidup: lite yang teruji live dan
            # flash bawaan konfigurasi; yang satu jadi cadangan yang lain.
            llm_fallback_model = (
                "gemini-3.8-flash"
                if llm_model == "gemini-3.5-flash-lite"
                else "gemini-3.5-flash-lite"
            )
        if llm_fallback_model == llm_model:
            llm_fallback_model = ""
        try:
            llm_timeout_seconds = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))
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
        llm_explanations_value = (
            os.getenv("LLM_EXPLANATIONS_ENABLED", "false").strip().lower() or "false"
        )
        if llm_explanations_value not in {"true", "false"}:
            raise ValueError("LLM_EXPLANATIONS_ENABLED must be true or false.")
        try:
            llm_explanations_max_calls = int(
                os.getenv("LLM_EXPLANATIONS_MAX_CALLS", "30") or "30"
            )
        except ValueError as error:
            raise ValueError("LLM_EXPLANATIONS_MAX_CALLS must be a number.") from error
        if not 0 <= llm_explanations_max_calls <= 198:
            raise ValueError("LLM_EXPLANATIONS_MAX_CALLS must be between 0 and 198.")
        if llm_provider != "none" and not llm_api_key:
            raise ValueError(f"{llm_provider.upper()}_API_KEY is required when LLM_PROVIDER={llm_provider}.")

        notification_app_url = os.getenv(
            "NOTIFICATION_APP_URL",
            "http://localhost:5173",
        ).strip().rstrip("/")
        app_url = urlparse(notification_app_url)
        local_http = app_url.scheme == "http" and app_url.hostname in {"localhost", "127.0.0.1"}
        if (
            not app_url.hostname
            or app_url.username
            or app_url.password
            or (app_url.scheme != "https" and not local_http)
        ):
            raise ValueError("NOTIFICATION_APP_URL must use HTTPS outside localhost.")
        try:
            notification_min_interval_seconds = float(
                os.getenv("NOTIFICATION_MIN_INTERVAL_SECONDS", "1")
            )
        except ValueError as error:
            raise ValueError("NOTIFICATION_MIN_INTERVAL_SECONDS must be a number.") from error
        if notification_min_interval_seconds < 0.1 or notification_min_interval_seconds > 60:
            raise ValueError("NOTIFICATION_MIN_INTERVAL_SECONDS must be between 0.1 and 60.")

        vapid_public_key = os.getenv("VAPID_PUBLIC_KEY", "").strip() or None
        vapid_private_key = os.getenv("VAPID_PRIVATE_KEY", "").strip() or None
        vapid_subject = os.getenv("VAPID_SUBJECT", "").strip() or None
        push_notifications_enabled_value = os.getenv(
            "PUSH_NOTIFICATIONS_ENABLED",
            "false",
        ).strip().lower()
        if push_notifications_enabled_value not in {"true", "false"}:
            raise ValueError("PUSH_NOTIFICATIONS_ENABLED must be true or false.")
        push_notifications_enabled = push_notifications_enabled_value == "true"

        if any((vapid_public_key, vapid_private_key, vapid_subject)):
            if not all((vapid_public_key, vapid_private_key, vapid_subject)):
                raise ValueError(
                    "VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must be set together."
                )
        if push_notifications_enabled and not all(
            (vapid_public_key, vapid_private_key, vapid_subject)
        ):
            raise ValueError("VAPID configuration is required when push notifications are enabled.")

        push_subscription_store = os.getenv(
            "PUSH_SUBSCRIPTION_STORE",
            "supabase",
        ).strip().lower()
        if push_subscription_store not in {"supabase", "memory"}:
            raise ValueError("PUSH_SUBSCRIPTION_STORE must be supabase or memory.")
        if push_subscription_store == "memory" and any(
            urlparse(origin).hostname not in {"localhost", "127.0.0.1"}
            or urlparse(origin).scheme != "http"
            for origin in origins
        ):
            raise ValueError("The memory push store is only allowed for localhost origins.")
        push_test_secret = os.getenv("PUSH_TEST_SECRET", "").strip() or None
        if push_test_secret and len(push_test_secret) < 32:
            raise ValueError("PUSH_TEST_SECRET must contain at least 32 characters.")

        if vapid_public_key and vapid_private_key and vapid_subject:
            public_bytes = _decode_vapid_key(vapid_public_key, 65, "VAPID_PUBLIC_KEY")
            if public_bytes[0] != 4:
                raise ValueError("VAPID_PUBLIC_KEY must be an uncompressed P-256 public key.")
            private_bytes = _decode_vapid_key(vapid_private_key, 32, "VAPID_PRIVATE_KEY")
            try:
                from cryptography.hazmat.primitives import serialization
                from cryptography.hazmat.primitives.asymmetric import ec

                private_number = int.from_bytes(private_bytes, "big")
                private_key = ec.derive_private_key(private_number, ec.SECP256R1())
                derived_public = private_key.public_key().public_bytes(
                    serialization.Encoding.X962,
                    serialization.PublicFormat.UncompressedPoint,
                )
            except (ImportError, ValueError) as error:
                raise ValueError("VAPID_PRIVATE_KEY is not a valid P-256 private key.") from error
            if not hmac.compare_digest(public_bytes, derived_public):
                raise ValueError("VAPID_PUBLIC_KEY does not match VAPID_PRIVATE_KEY.")

            subject_url = urlparse(vapid_subject)
            valid_mailto = (
                subject_url.scheme == "mailto"
                and bool(subject_url.path)
                and "@" in subject_url.path
                and not subject_url.query
                and not subject_url.fragment
            )
            valid_https = (
                subject_url.scheme == "https"
                and bool(subject_url.hostname)
                and not subject_url.username
                and not subject_url.password
            )
            if not (valid_mailto or valid_https):
                raise ValueError("VAPID_SUBJECT must be a mailto: address or HTTPS URL.")

        refresh_internal_key = os.getenv("REFRESH_INTERNAL_KEY", "").strip() or None
        if refresh_internal_key and len(refresh_internal_key) < 32:
            raise ValueError("REFRESH_INTERNAL_KEY must contain at least 32 characters.")
        refresh_scheduler_value = (
            os.getenv("REFRESH_SCHEDULER_ENABLED", "false").strip().lower() or "false"
        )
        if refresh_scheduler_value not in {"true", "false"}:
            raise ValueError("REFRESH_SCHEDULER_ENABLED must be true or false.")
        try:
            refresh_interval_hours = float(os.getenv("REFRESH_INTERVAL_HOURS", "3") or "3")
        except ValueError as error:
            raise ValueError("REFRESH_INTERVAL_HOURS must be a number.") from error
        if refresh_interval_hours <= 0 or refresh_interval_hours > 12:
            raise ValueError(
                "REFRESH_INTERVAL_HOURS must be above 0 and at most 12 "
                "(the data freshness rule is 12 hours)."
            )
        refresh_interval_seconds = None
        raw_interval_seconds = os.getenv("REFRESH_INTERVAL_SECONDS", "").strip()
        if raw_interval_seconds:
            try:
                refresh_interval_seconds = float(raw_interval_seconds)
            except ValueError as error:
                raise ValueError("REFRESH_INTERVAL_SECONDS must be a number.") from error
            if refresh_interval_seconds < 5:
                raise ValueError("REFRESH_INTERVAL_SECONDS must be at least 5.")

        return cls(
            supabase_url=url or None,
            supabase_anon_key=key or None,
            supabase_service_role_key=service_role_key or None,
            cors_origins=origins,
            llm_provider=llm_provider,
            llm_api_key=llm_api_key,
            groq_api_key=os.getenv("GROQ_API_KEY", "").strip() or None,
            llm_model=llm_model,
            llm_fallback_model=llm_fallback_model,
            llm_timeout_seconds=llm_timeout_seconds,
            llm_min_interval_seconds=llm_min_interval_seconds,
            llm_explanations_enabled=llm_explanations_value == "true",
            llm_explanations_max_calls=llm_explanations_max_calls,
            notification_app_url=notification_app_url,
            notification_min_interval_seconds=notification_min_interval_seconds,
            vapid_public_key=vapid_public_key,
            vapid_private_key=vapid_private_key,
            vapid_subject=vapid_subject,
            push_notifications_enabled=push_notifications_enabled,
            push_subscription_store=push_subscription_store,
            refresh_internal_key=refresh_internal_key,
            refresh_scheduler_enabled=refresh_scheduler_value == "true",
            refresh_interval_hours=refresh_interval_hours,
            refresh_interval_seconds=refresh_interval_seconds,
            push_test_secret=push_test_secret,
        )
