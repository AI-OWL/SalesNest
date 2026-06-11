from app.core.db_config_check import (
    database_config_error_message,
    database_url_looks_like_placeholder,
)


def test_detects_region_placeholder():
    url = "postgresql://postgres.x:pass@aws-0-REGION.pooler.supabase.com:6543/postgres"
    assert database_url_looks_like_placeholder(url) is True
    assert database_config_error_message("supabase", url) is not None


def test_accepts_realistic_url():
    url = "postgresql://postgres.abc:pass@aws-0-us-east-1.pooler.supabase.com:6543/postgres"
    assert database_url_looks_like_placeholder(url) is False
