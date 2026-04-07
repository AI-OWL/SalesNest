"""Industry sector profiles for prompts, scenarios, and voice sessions."""

from app.features.sector.sector_registry import (
    SECTOR_REGISTRY,
    SectorProfile,
    get_sector_context_injection,
    infer_sector_id_from_industry_text,
    sector_label_for_session_metadata,
)

__all__ = [
    "SECTOR_REGISTRY",
    "SectorProfile",
    "get_sector_context_injection",
    "infer_sector_id_from_industry_text",
    "sector_label_for_session_metadata",
]
