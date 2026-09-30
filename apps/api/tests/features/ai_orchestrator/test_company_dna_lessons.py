"""Company Information lesson generator heuristics."""

from uuid import uuid4

import pytest
from hatch.company_dna.lesson_generator import (
    COMPANY_DNA_BLOCK_TYPES,
    _heuristic_who_we_are,
    clear_company_dna_bundle_cache,
)


def test_company_dna_block_types():
    assert "read_company_who_we_are" in COMPANY_DNA_BLOCK_TYPES
    assert "read_company_mission_values" in COMPANY_DNA_BLOCK_TYPES
    assert "module_assessment" in COMPANY_DNA_BLOCK_TYPES


def test_heuristic_who_we_are_three_columns():
    payload = _heuristic_who_we_are("Acme", "COMPANY: Acme\nPRODUCT: widgets")
    assert payload["title"] == "Lesson 1 — Who We Are"
    assert len(payload["columns"]) == 3
    assert payload["columns"][0]["heading"] == "Company Introduction"
    assert isinstance(payload.get("sections"), list)
    assert len(payload["sections"]) >= 3


@pytest.mark.asyncio
async def test_bundle_cache_clear():
    clear_company_dna_bundle_cache(uuid4())
    clear_company_dna_bundle_cache()
