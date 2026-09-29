"""Company Information / sector injection must frame the org as the trainee's employer."""

from app.features.sector.sector_registry import get_sector_context_injection


def test_sector_injection_frames_company_as_reps_not_bots():
    block = get_sector_context_injection(
        "automobile",
        {
            "company_name": "Coughlin Kia Pataskala",
            "icp_description": "Local retail car buyers",
            "sales_methodology": "Consultative needs assessment",
        },
    )
    assert "Coughlin Kia Pataskala" in block
    assert "NOT yours" in block or "NOT your" in block
    assert "Never say you work there" in block
    assert 'never say you are "from" that company' in block
    # Must not present company_name as the bot's own identity label
    assert "- company name: Coughlin Kia Pataskala" not in block.lower()
    assert "you are from coughlin" not in block.lower()
    assert "calling from coughlin" not in block.lower()
    assert (
        "NOT a salesperson" in block
        or "NOT a salesperson, BDC" in block
        or "car buyer" in block.lower()
    )


def test_sector_injection_without_dna_stays_prospect():
    block = get_sector_context_injection("automobile", None)
    assert "car buyer or prospect" in block.lower() or "realistic" in block.lower()
    assert "customer" in block.lower() or "prospect" in block.lower()
