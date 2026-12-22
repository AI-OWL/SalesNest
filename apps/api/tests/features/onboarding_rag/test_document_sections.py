"""Uploaded playbook sections must be copied from the document, not invented."""

from app.features.onboarding_rag.document_sections import (
    extract_document_sections,
    sections_supported_by_document,
    value_supported_by_context,
)


PLAYBOOK = """
Northline Auto Group
Company overview
We sell vehicles and service plans to drivers in the Pacific Northwest.

Sales Scripts And Closing
Open with the trade-in value, then confirm the monthly payment the buyer can carry.
Close by booking the delivery appointment before the buyer leaves the lot.

Top Performer Profile
Top reps confirm the buyer, the co-buyer, and the decision date on the first visit.
They send the window sticker and a payment quote the same day.

Core Values
Put the driver first.
Keep every fee on the worksheet.
Follow up within one business day.

Additional Notes
Weekend traffic peaks after 2pm. Fleet deals need a manager before any discount.

Pricing
Service plans start at $49 per month.
"""


def test_mock_playbook_sections_are_copied_verbatim():
    sections = extract_document_sections(PLAYBOOK)
    assert "trade-in value" in sections["sales_process.scripts_and_closing"]
    assert "delivery appointment" in sections["sales_process.scripts_and_closing"]
    assert "co-buyer" in sections["training.top_performer_description"]
    assert "Put the driver first" in sections["communication.core_values"]
    assert "Fleet deals need a manager" in sections["company_setup.additional_notes"]
    # The next heading must not leak into the previous section.
    assert "Service plans start" not in sections["company_setup.additional_notes"]
    grounded = sections_supported_by_document(sections, PLAYBOOK)
    assert set(grounded) >= {
        "sales_process.scripts_and_closing",
        "training.top_performer_description",
        "communication.core_values",
        "company_setup.additional_notes",
    }


def test_invented_wording_is_rejected():
    assert value_supported_by_context(
        "Close by booking the delivery appointment before the buyer leaves the lot.",
        PLAYBOOK,
    )
    assert not value_supported_by_context(
        "Offer a complimentary helicopter tour and waive the documentation fee.",
        PLAYBOOK,
    )


def test_markdown_headings_still_match():
    text = "# Core Values\nShip weekly.\nTell the truth.\n\n# Additional Notes\nEMEA partners close the contract.\n"
    sections = extract_document_sections(text)
    assert "Ship weekly" in sections["communication.core_values"]
    assert "EMEA partners" in sections["company_setup.additional_notes"]
