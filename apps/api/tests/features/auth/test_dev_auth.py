"""Tests for local development auth bypass."""

from app.features.auth.dev_auth import (
    DEV_AUTH_TOKEN,
    DEV_SALESREP_TOKEN,
    DEV_SALESREP_USER_ID,
    DEV_USER_ID,
    dev_auth_enabled,
    dev_user_from_token,
    is_dev_auth_token,
)


def test_dev_token_recognized_when_debug():
    assert dev_auth_enabled() is True
    assert is_dev_auth_token(DEV_AUTH_TOKEN) is True
    assert is_dev_auth_token(DEV_SALESREP_TOKEN) is True
    assert is_dev_auth_token("not-a-dev-token") is False


def test_dev_user_from_token():
    user = dev_user_from_token(DEV_AUTH_TOKEN)
    assert user is not None
    assert user.id == str(DEV_USER_ID)
    assert user.email == "dev@localhost"

    rep = dev_user_from_token(DEV_SALESREP_TOKEN)
    assert rep is not None
    assert rep.id == str(DEV_SALESREP_USER_ID)
    assert rep.email == "salesrep1@dev.local"
