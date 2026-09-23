from __future__ import annotations

from functools import lru_cache
from typing import Optional

from supabase import Client, create_client

from app.features.platform_ops.settings_bridge import get_settings


@lru_cache
def get_supabase_client() -> Optional[Client]:
    settings = get_settings()
    if settings.db_mode != "supabase":
        return None
    if not settings.supabase_url or not settings.supabase_service_role_key:
        return None
    return create_client(settings.supabase_url, settings.supabase_service_role_key)
