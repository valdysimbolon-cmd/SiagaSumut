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
    llm_timeout_seconds: float = 12.0
    llm_min_interval_seconds: float = 1.0
    notification_app_url: str = "http://localhost:5173"
    telegram_bot_token: str | None = None
    telegram_bot_username: str | None = None
    telegram_webhook_secret: str | None = None
    whatsapp_access_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    whatsapp_business_phone: str | None = None
    whatsapp_app_secret: str | None = None
    whatsapp_verify_token: str | None = None
    whatsapp_template_name: str | None = None
    whatsapp_template_language: str = "id"
    whatsapp_api_version: str = "v22.0"
    notification_min_interval_seconds: float = 1.0
    notifications_enabled: bool = False
    vapid_public_key: str | None = None
    vapid_private_key: str | None = field(default=None, repr=False)
    vapid_subject: str | None = None
    push_notifications_enabled: bool = False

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
        telegram_bot_username = os.getenv("TELEGRAM_BOT_USERNAME", "").strip().lstrip("@") or None
        telegram_webhook_secret = os.getenv("TELEGRAM_WEBHOOK_SECRET", "").strip() or None
        whatsapp_business_phone = os.getenv("WHATSAPP_BUSINESS_PHONE", "").strip().lstrip("+") or None
        whatsapp_api_version = os.getenv("WHATSAPP_API_VERSION", "v22.0").strip() or "v22.0"
        if telegram_bot_username and not re.fullmatch(r"[A-Za-z0-9_]{5,32}", telegram_bot_username):
            raise ValueError("TELEGRAM_BOT_USERNAME has an invalid format.")
        if telegram_webhook_secret and not re.fullmatch(r"[A-Za-z0-9_-]{1,256}", telegram_webhook_secret):
            raise ValueError("TELEGRAM_WEBHOOK_SECRET has an invalid format.")
        if whatsapp_business_phone and not whatsapp_business_phone.isdigit():
            raise ValueError("WHATSAPP_BUSINESS_PHONE must contain digits only.")
        if not re.fullmatch(r"v[0-9]+\.[0-9]+", whatsapp_api_version):
            raise ValueError("WHATSAPP_API_VERSION must have a format such as v22.0.")
        try:
            notification_min_interval_seconds = float(
                os.getenv("NOTIFICATION_MIN_INTERVAL_SECONDS", "1")
            )
        except ValueError as error:
            raise ValueError("NOTIFICATION_MIN_INTERVAL_SECONDS must be a number.") from error
        if notification_min_interval_seconds < 0.1 or notification_min_interval_seconds > 60:
            raise ValueError("NOTIFICATION_MIN_INTERVAL_SECONDS must be between 0.1 and 60.")
        notifications_enabled_value = os.getenv("NOTIFICATIONS_ENABLED", "false").strip().lower()
        if notifications_enabled_value not in {"true", "false"}:
            raise ValueError("NOTIFICATIONS_ENABLED must be true or false.")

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

        return cls(
            supabase_url=url or None,
            supabase_anon_key=key or None,
            supabase_service_role_key=service_role_key or None,
            cors_origins=origins,
            llm_provider=llm_provider,
            llm_api_key=llm_api_key,
            groq_api_key=os.getenv("GROQ_API_KEY", "").strip() or None,
            llm_model=llm_model,
            llm_timeout_seconds=llm_timeout_seconds,
            llm_min_interval_seconds=llm_min_interval_seconds,
            notification_app_url=notification_app_url,
            telegram_bot_token=os.getenv("TELEGRAM_BOT_TOKEN", "").strip() or None,
            telegram_bot_username=telegram_bot_username,
            telegram_webhook_secret=telegram_webhook_secret,
            whatsapp_access_token=os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip() or None,
            whatsapp_phone_number_id=os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip() or None,
            whatsapp_business_phone=whatsapp_business_phone,
            whatsapp_app_secret=os.getenv("WHATSAPP_APP_SECRET", "").strip() or None,
            whatsapp_verify_token=os.getenv("WHATSAPP_VERIFY_TOKEN", "").strip() or None,
            whatsapp_template_name=os.getenv("WHATSAPP_TEMPLATE_NAME", "").strip() or None,
            whatsapp_template_language=os.getenv("WHATSAPP_TEMPLATE_LANGUAGE", "id").strip() or "id",
            whatsapp_api_version=whatsapp_api_version,
            notification_min_interval_seconds=notification_min_interval_seconds,
            notifications_enabled=notifications_enabled_value == "true",
            vapid_public_key=vapid_public_key,
            vapid_private_key=vapid_private_key,
            vapid_subject=vapid_subject,
            push_notifications_enabled=push_notifications_enabled,
        )
