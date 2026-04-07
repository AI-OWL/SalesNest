"""Industry sector profiles for prompts, scenarios, and voice sessions."""

from app.features.sector.sector_registry import (
    SECTOR_REGISTRY,
    SectorProfile,
    get_sector_context_injection,
)

__all__ = ["SECTOR_REGISTRY", "SectorProfile", "get_sector_context_injection"]
