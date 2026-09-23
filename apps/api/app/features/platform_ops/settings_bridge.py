"""Adapt SalesNest settings to the attribute names used by ported platform ops code."""

from __future__ import annotations

from functools import lru_cache
from typing import Optional

from app.core.config import settings as sn_settings


class PlatformOpsSettings:
    """Thin adapter so ported services can read lowercase platform-style attrs."""

    @property
    def debug(self) -> bool:
        return bool(sn_settings.DEBUG)

    @property
    def db_mode(self) -> str:
        return (sn_settings.DB_MODE or "supabase").lower()

    @property
    def direct_url(self) -> str:
        url = (sn_settings.DIRECT_URL or sn_settings.DATABASE_URL or "").strip()
        if not url:
            raise RuntimeError("DIRECT_URL (or DATABASE_URL) is required for platform ops")
        return url.strip('"').strip("'")

    @property
    def async_database_url(self) -> str:
        url = self.direct_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+asyncpg://", 1)
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+asyncpg://", 1)
        return url

    @property
    def db_pool_size(self) -> int:
        # Session-mode Supabase pooler is capped (~15). Main API already holds sync
        # connections — keep ops async pool to a single checkout.
        return 1

    @property
    def db_max_overflow(self) -> int:
        return 0

    @property
    def supabase_url(self) -> Optional[str]:
        return sn_settings.SUPABASE_URL

    @property
    def supabase_service_role_key(self) -> Optional[str]:
        return sn_settings.SUPABASE_SERVICE_ROLE_KEY

    @property
    def supabase_anon_key(self) -> Optional[str]:
        return sn_settings.SUPABASE_ANON_KEY

    @property
    def resend_api_key(self) -> Optional[str]:
        key = (sn_settings.RESEND_API_KEY or "").strip()
        return key or None

    @property
    def email_from(self) -> Optional[str]:
        value = (sn_settings.EMAIL_FROM or "").strip()
        return value or None

    @property
    def salesnest_app_url(self) -> str:
        return (sn_settings.FRONTEND_URL or "http://localhost:3000").rstrip("/")

    @property
    def frontend_url(self) -> str:
        return self.salesnest_app_url

    @property
    def openai_api_key(self) -> Optional[str]:
        key = (sn_settings.OPENAI_API_KEY or "").strip()
        return key or None

    @property
    def openai_model(self) -> str:
        return getattr(sn_settings, "DEFAULT_CHAT_MODEL", None) or "gpt-4o-mini"

    @property
    def aws_region(self) -> str:
        return getattr(sn_settings, "AWS_REGION", None) or "us-east-1"

    @property
    def aws_access_key_id(self) -> Optional[str]:
        key = (getattr(sn_settings, "AWS_ACCESS_KEY_ID", None) or "").strip()
        return key or None

    @property
    def aws_secret_access_key(self) -> Optional[str]:
        key = (getattr(sn_settings, "AWS_SECRET_ACCESS_KEY", None) or "").strip()
        return key or None

    @property
    def aws_cost_asg_prefix(self) -> str:
        raw = (getattr(sn_settings, "AWS_COST_ASG_PREFIX", None) or "salesnest").strip()
        return raw or "salesnest"

    @property
    def supabase_plan_monthly_usd(self) -> float:
        try:
            return float(getattr(sn_settings, "SUPABASE_PLAN_MONTHLY_USD", 25.0) or 25.0)
        except (TypeError, ValueError):
            return 25.0

    @property
    def infra_misc_monthly_usd(self) -> float:
        try:
            return float(getattr(sn_settings, "INFRA_MISC_MONTHLY_USD", 15.0) or 15.0)
        except (TypeError, ValueError):
            return 15.0


Settings = PlatformOpsSettings


@lru_cache
def get_settings() -> PlatformOpsSettings:
    return PlatformOpsSettings()


settings = get_settings()
