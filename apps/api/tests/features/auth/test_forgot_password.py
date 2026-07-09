"""Password reset helpers."""

from unittest.mock import MagicMock, patch

from app.features.auth import routes as auth_routes


def test_recovery_reset_url_uses_frontend_domain_only():
    props = MagicMock()
    props.hashed_token = "abc123token"
    link_resp = MagicMock()
    link_resp.properties = props
    admin = MagicMock()
    admin.auth.admin.generate_link.return_value = link_resp

    with patch.object(auth_routes.settings, "FRONTEND_URL", "https://app.salesnest.org"):
        url = auth_routes._recovery_reset_url(admin, "user@example.com")

    assert url.startswith("https://app.salesnest.org/auth/reset-password?")
    assert "token_hash=abc123token" in url
    assert "type=recovery" in url
    assert "supabase.co" not in url
    admin.auth.admin.generate_link.assert_called_once()


def test_auth_user_exists_checks_auth_users_table():
    db = MagicMock()
    db.execute.return_value.fetchone.return_value = (1,)

    with patch.object(auth_routes.settings, "DB_MODE", "supabase"):
        assert auth_routes._auth_user_exists(db, "user@example.com") is True


def test_auth_user_exists_ignores_profile_only_rows():
    db = MagicMock()
    db.execute.return_value.fetchone.return_value = None
    profile_query = MagicMock()
    profile_query.filter.return_value.first.return_value = MagicMock()
    db.query.return_value = profile_query

    with patch.object(auth_routes.settings, "DB_MODE", "supabase"):
        assert auth_routes._auth_user_exists(db, "user@example.com") is False
