"""Store DNA completion belongs to the dealership, not the invited manager."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock

from app.features.owner_portfolio.store_dna import (
    copy_company_dna_to_store,
    maybe_skip_admin_onboarding_if_store_dna_complete,
    owner_portfolio_dna_completion_pct,
    store_dna_complete,
)
from app.models.company_dna import CompanyDna
from app.models.organizations import Organization
from app.models.profiles import Profile


def test_copy_company_dna_creates_independent_row():
    source_id = uuid.uuid4()
    dest_id = uuid.uuid4()
    source_dna_id = uuid.uuid4()
    source = CompanyDna(
        id=source_dna_id,
        organization_id=source_id,
        company_name="North",
        product_description="Original pitch",
        health_scores={"overall": 90},
        icp_profile={"segment": "luxury"},
    )
    dest_org = Organization(id=dest_id, name="South")
    added: list[CompanyDna] = []
    dna_lookups = {"n": 0}

    db = MagicMock()

    def query(model):
        q = MagicMock()
        if model is CompanyDna:

            def first():
                dna_lookups["n"] += 1
                # 1: source org DNA, 2: dest org DNA (none yet)
                if dna_lookups["n"] == 1:
                    return source
                return None

            q.filter.return_value.first.side_effect = first
        else:
            q.filter.return_value.first.return_value = dest_org
        return q

    db.query.side_effect = query
    db.add.side_effect = added.append

    copied = copy_company_dna_to_store(db, source_org_id=source_id, dest_org_id=dest_id)
    assert copied is not None
    assert copied.id != source_dna_id
    assert copied.organization_id == dest_id
    assert copied.product_description == "Original pitch"
    copied.product_description = "South-only edit"
    assert source.product_description == "Original pitch"
    copied.icp_profile["segment"] = "mass"
    assert source.icp_profile["segment"] == "luxury"


def test_owner_portfolio_dna_hides_placeholder_shell_score():
    org_id = uuid.uuid4()
    org = Organization(id=org_id, name="New Store", dna_setup_mode=None)
    dna = CompanyDna(
        id=uuid.uuid4(),
        organization_id=org_id,
        company_name="New Store",
        health_scores={"overall": 3},
    )
    assert owner_portfolio_dna_completion_pct(org, dna) is None


def test_owner_portfolio_dna_shows_when_setup_started():
    org_id = uuid.uuid4()
    org = Organization(id=org_id, name="Store", dna_setup_mode="self")
    dna = CompanyDna(
        id=uuid.uuid4(),
        organization_id=org_id,
        company_name="Store",
        health_scores={"overall": 8},
    )
    assert owner_portfolio_dna_completion_pct(org, dna) == 8.0


def test_store_dna_complete_uses_live_org_not_invite_payload():
    org_id = uuid.uuid4()
    org = Organization(id=org_id, name="Store", dna_completed_at=datetime.now(timezone.utc))
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = org
    assert store_dna_complete(db, org_id) is True


def test_admin_skip_evaluates_store_at_call_time():
    """Owner invited a manager, then completed DNA before accept — skip at accept."""
    org_id = uuid.uuid4()
    org = Organization(
        id=org_id,
        name="Store",
        dna_completed_at=datetime.now(timezone.utc),
        dna_setup_mode="done",
    )
    profile = Profile(
        id=uuid.uuid4(),
        email="mgr@example.com",
        role="admin",
        organization_id=org_id,
        onboarding_completed=False,
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = org

    skipped = maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)
    assert skipped is True
    assert profile.onboarding_completed is True
    assert profile.onboarding_data["store_dna_already_complete"] is True
