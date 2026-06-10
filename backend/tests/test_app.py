"""Minimal tests so pytest collects and passes in CI until more tests are added."""


def test_app_imports():
    """Verify app and main module can be imported (smoke test)."""
    from app.config import settings  # noqa: F401
    from main import app  # noqa: F401

    assert app is not None
