"""
Backward-compatible shim — settings live in ``app.core.config``.

Prefer: ``from app.core.config import settings``
"""

from app.core.config import Settings, settings

__all__ = ["Settings", "settings"]
