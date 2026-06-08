"""Minimal tests so pytest collects and passes in CI until more tests are added."""

import sys


def test_app_imports():
    """Verify core modules and training-hub router import (smoke test)."""
    from app.bootstrap_paths import ensure_app_paths
    from app.config import settings  # noqa: F401

    ensure_app_paths()
    from training_hub.routes import router  # noqa: F401

    assert router is not None

    if sys.version_info < (3, 10):
        # Full FastAPI app import needs 3.10+ union syntax in route annotations.
        return

    from main import app  # noqa: F401

    assert app is not None
