"""Real visitor notes stay out of practice, and out of CRM, until consent is logged."""

from __future__ import annotations


def consent_allows_enrollment(consented: bool, consent_detail: str | None) -> bool:
    return bool(consented) and bool((consent_detail or "").strip())


class ConsentRequired(Exception):
    """CRM contact creation and marketing enrollment stop here."""

    detail = (
        "A CRM contact or marketing enrollment needs consented_to_next_step "
        "and a non-empty consent_detail. This note does not have both."
    )
