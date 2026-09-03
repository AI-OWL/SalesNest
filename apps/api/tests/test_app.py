"""Smoke tests — config and full FastAPI app import (CI gate)."""

from app.bootstrap_paths import ensure_app_paths


def test_app_imports():
    """Verify core modules, training-hub catalogs, and main app load."""
    from app.config import settings  # noqa: F401

    ensure_app_paths()
    from training_hub.data.real_estate_scenarios import ALL_SCENARIOS  # noqa: F401
    from training_hub.models.scenario import PredefinedScenario  # noqa: F401

    from main import app

    assert app is not None
    assert app.title == "SalesNest API"
    assert len(app.routes) > 0
    paths = {getattr(r, "path", "") for r in app.routes}
    assert not any(str(p).startswith("/api/training-hub") for p in paths)
