"""Smoke tests — config, training hub, and full FastAPI app import (CI gate)."""

from app.bootstrap_paths import ensure_app_paths


def test_app_imports():
    """Verify core modules, training-hub router, and main app load."""
    from app.config import settings  # noqa: F401

    ensure_app_paths()
    from training_hub.routes import router  # noqa: F401

    assert router is not None

    from main import app  # noqa: F401

    assert app is not None
    assert app.title == "SalesNest API"
    assert len(app.routes) > 0
