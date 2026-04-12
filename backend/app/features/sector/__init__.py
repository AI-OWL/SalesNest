"""Industry / sector context for voice, scenarios, and Hatch."""

from .sector_registry import (
    SECTOR_REGISTRY,
    SectorProfile,
    get_sector_context_injection,
)

__all__ = [
    "SECTOR_REGISTRY",
    "SectorProfile",
    "get_sector_context_injection",
]
