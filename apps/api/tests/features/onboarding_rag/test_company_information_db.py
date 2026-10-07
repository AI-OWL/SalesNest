"""
Real-Postgres checks for the Company Information hardening tables and SQL.

Opt-in only (never probes a default URL, so it cannot hit a shared database by accident):

    COMPANY_INFO_TEST_DATABASE_URL=postgresql://user@localhost:55432/scratch pytest ...

On a scratch database the minimal parent tables (organizations, profiles,
onboarding_rag_autofill_maps) are created if missing; on a real schema they already exist
and are left untouched. Every row is created under fresh UUIDs and deleted on teardown.
"""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.features.onboarding_rag import company_information_service as svc
from app.features.onboarding_rag import conflict_store, field_flags_store
from app.features.onboarding_rag.field_meta import upsert_org_field_meta
from app.features.onboarding_rag.schemas import (
    FlagOutdatedRequest,
    ResolveConflictRequest,
    ResolveFlagsRequest,
)

_URL = os.environ.get("COMPANY_INFO_TEST_DATABASE_URL", "").strip()
pytestmark = pytest.mark.skipif(not _URL, reason="set COMPANY_INFO_TEST_DATABASE_URL to run")

_MIGRATIONS = Path(__file__).resolve().parents[3] / "migrations"
_STUBS = """
CREATE TABLE IF NOT EXISTS organizations (id UUID PRIMARY KEY);
CREATE TABLE IF NOT EXISTS profiles (id UUID PRIMARY KEY, full_name TEXT);
CREATE TABLE IF NOT EXISTS onboarding_rag_autofill_maps (
    session_id TEXT PRIMARY KEY,
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
"""
KEY = "products.pricing_model"
CANDS = [
    {
        "value": "$99/mo",
        "sources": [
            {"filename": "deck.pdf", "page": 3, "document_date": "2026-01-02T00:00:00+00:00"}
        ],
    },
    {"value": "$129/mo", "sources": [{"filename": "pager.pdf", "page": 1, "document_date": None}]},
]


@pytest.fixture(scope="module")
def Session():
    url = _URL.replace("postgresql://", "postgresql+psycopg2://", 1)
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text(_STUBS))
        for name in (
            "company_information_field_health.sql",
            "company_information_conflicts.sql",
            "company_information_field_flags.sql",
        ):
            conn.execute(text((_MIGRATIONS / name).read_text()))
    yield sessionmaker(bind=engine)
    engine.dispose()


@pytest.fixture
def world(Session):
    ids = {k: str(uuid.uuid4()) for k in ("org1", "org2", "admin", "rep", "rep2")}
    sid = f"sess-{uuid.uuid4()}"
    with Session() as db:
        for k in ("org1", "org2"):
            db.execute(text("INSERT INTO organizations (id) VALUES (:id)"), {"id": ids[k]})
        for k, name in (("admin", "Ada Admin"), ("rep", "Rita Rep"), ("rep2", "Sam Rep")):
            db.execute(
                text("INSERT INTO profiles (id, full_name) VALUES (:id, :n)"),
                {"id": ids[k], "n": name},
            )
        db.execute(
            text(
                "INSERT INTO onboarding_rag_autofill_maps (session_id, fields) VALUES (:sid, CAST(:f AS jsonb))"
            ),
            {
                "sid": sid,
                "f": json.dumps(
                    {
                        KEY: {
                            "field_key": KEY,
                            "value": "",
                            "autofill": "conflict",
                            "conflict_candidates": CANDS,
                        }
                    }
                ),
            },
        )
        db.commit()
    yield {**ids, "sid": sid}
    with Session() as db:
        db.execute(
            text("DELETE FROM company_information_conflicts WHERE session_id = :sid"), {"sid": sid}
        )
        db.execute(
            text("DELETE FROM onboarding_rag_autofill_maps WHERE session_id = :sid"), {"sid": sid}
        )
        db.execute(
            text("DELETE FROM organizations WHERE id IN (:a, :b)"),
            {"a": ids["org1"], "b": ids["org2"]},
        )
        db.execute(
            text("DELETE FROM profiles WHERE id IN (:a, :b, :c)"),
            {"a": ids["admin"], "b": ids["rep"], "c": ids["rep2"]},
        )
        db.commit()


def _seed_conflict(Session, w):
    with Session() as db:
        conflict_store.sync_session_conflicts(db, w["sid"], {KEY: CANDS}, [KEY])
        assert conflict_store.bind_session_to_org(db, w["sid"], w["org1"]) == 1
        db.commit()
        return conflict_store.list_org_conflicts(db, w["org1"])[0]["id"]


def test_conflict_lifecycle_against_postgres(Session, world):
    cid = _seed_conflict(Session, world)
    with Session() as db:
        item = svc.resolve_conflict(
            db, world["org1"], world["admin"], cid, ResolveConflictRequest(candidate_index=1)
        )
        db.commit()
    assert item.status == "resolved" and item.resolved_value == "$129/mo"

    with Session() as db:
        fields = db.execute(
            text("SELECT fields FROM onboarding_rag_autofill_maps WHERE session_id = :sid"),
            {"sid": world["sid"]},
        ).scalar()
        meta = (
            db.execute(
                text(
                    "SELECT value_source, confidence_score, source_document_date FROM company_information_field_meta "
                    "WHERE organization_id = :o AND field_key = :k"
                ),
                {"o": world["org1"], "k": KEY},
            )
            .mappings()
            .first()
        )
    assert fields[KEY]["value"] == "$129/mo" and fields[KEY]["human_resolved"] is True
    assert fields[KEY]["conflict_candidates"] == []
    assert meta["value_source"] == "conflict_resolution" and meta["confidence_score"] == 1.0
    assert meta["source_document_date"] is None  # pager.pdf is undated

    # Same competing values again: the human's decision stands.
    with Session() as db:
        resolved = conflict_store.sync_session_conflicts(
            db, world["sid"], {KEY: list(reversed(CANDS))}, [KEY]
        )
        db.commit()
        status = conflict_store.list_org_conflicts(db, world["org1"])[0]["status"]
    assert resolved == {KEY: "$129/mo"} and status == "resolved"

    # Extraction cannot overwrite the human-resolved provenance.
    with Session() as db:
        upsert_org_field_meta(
            db, uuid.UUID(world["org1"]), {KEY: {"value": "$99/mo", "confidence": 0.4}}, "sess"
        )
        db.commit()
        src = db.execute(
            text(
                "SELECT value_source FROM company_information_field_meta WHERE organization_id = :o AND field_key = :k"
            ),
            {"o": world["org1"], "k": KEY},
        ).scalar()
    assert src == "conflict_resolution"

    # New evidence reopens it.
    with Session() as db:
        new = [CANDS[0], {"value": "$149/mo", "sources": [{"filename": "new.pdf"}]}]
        resolved = conflict_store.sync_session_conflicts(db, world["sid"], {KEY: new}, [KEY])
        db.commit()
        row = conflict_store.list_org_conflicts(db, world["org1"])[0]
    assert resolved == {} and row["status"] == "unresolved" and row["resolved_value"] is None


def test_conflicts_are_invisible_across_orgs(Session, world):
    cid = _seed_conflict(Session, world)
    with Session() as db:
        assert conflict_store.lock_org_conflict(db, world["org2"], cid) is None
        assert svc.list_conflicts(db, world["org2"]).conflicts == []
        with pytest.raises(svc.NotFound):
            svc.resolve_conflict(
                db, world["org2"], world["admin"], cid, ResolveConflictRequest(candidate_index=0)
            )
        assert svc.defer_conflicts(db, world["org2"], world["admin"]).deferred_count == 0
        db.rollback()
        assert svc.list_conflicts(db, world["org1"]).unresolved_count == 1


def test_defer_all_then_counts(Session, world):
    _seed_conflict(Session, world)
    with Session() as db:
        out = svc.defer_conflicts(db, world["org1"], world["admin"])
        db.commit()
    assert (out.unresolved_count, out.deferred_count) == (0, 1)


def test_resolved_status_requires_a_value(Session, world):
    cid = _seed_conflict(Session, world)
    with Session() as db:
        with pytest.raises(IntegrityError):
            db.execute(
                text(
                    "UPDATE company_information_conflicts SET status = 'resolved' WHERE id = CAST(:id AS uuid)"
                ),
                {"id": cid},
            )
            db.flush()
        db.rollback()


def test_flag_flow_against_postgres(Session, world, monkeypatch):
    notified = []
    monkeypatch.setattr(
        svc, "_notify_admins_of_flag", lambda db, org, uid, key, name: notified.append(uid) or 1
    )
    old = datetime.now(timezone.utc) - timedelta(days=10)
    with Session() as db:
        upsert_org_field_meta(
            db,
            uuid.UUID(world["org1"]),
            {KEY: {"value": "$99/mo", "confidence": 0.9, "source_document_date": old.isoformat()}},
            "sess",
        )
        db.commit()

    body = FlagOutdatedRequest(
        reason="We dropped the $99 plan", origin="practice_feedback", scenario_id="sc-1"
    )
    with Session() as db:
        first = svc.flag_field_outdated(db, world["org1"], world["rep"], "Rita Rep", KEY, body)
        db.commit()
    with Session() as db:
        repeat = svc.flag_field_outdated(db, world["org1"], world["rep"], "Rita Rep", KEY, body)
        second = svc.flag_field_outdated(db, world["org1"], world["rep2"], "Sam Rep", KEY, body)
        db.commit()
    assert first.created and first.admins_notified and first.flag.flagged_by_name == "Rita Rep"
    assert not repeat.created and repeat.flag.id == first.flag.id
    assert second.created and not second.admins_notified
    assert notified == [world["rep"]]

    with Session() as db:
        health = svc.org_company_health(db, world["org1"])
        flagged_by = db.execute(
            text(
                "SELECT flagged_outdated_by FROM company_information_field_meta WHERE organization_id = :o AND field_key = :k"
            ),
            {"o": world["org1"], "k": KEY},
        ).scalar()
        assert svc.org_company_health(db, world["org2"]).fields == {}
        assert svc.list_field_flags(db, world["org2"]).flags == []
    assert health.fields[KEY].freshness == "manually_flagged"
    assert health.fields[KEY].open_flags == 2
    assert str(flagged_by) == world["rep"]

    with Session() as db:
        out = svc.resolve_field_flags(
            db, world["org1"], world["admin"], KEY, ResolveFlagsRequest(resolution="corrected")
        )
        db.commit()
        health = svc.org_company_health(db, world["org1"])
        flags = svc.list_field_flags(db, world["org1"], KEY).flags
    assert out.closed_flags == 2
    assert health.fields[KEY].freshness == "fresh"
    assert health.fields[KEY].value_source == "admin_entry"
    assert {f.status for f in flags} == {"corrected"}

    # A field nobody extracted can still be flagged and shows up as flagged.
    with Session() as db:
        svc.flag_field_outdated(
            db,
            world["org1"],
            world["rep"],
            "Rita Rep",
            "icp.common_objections",
            FlagOutdatedRequest(reason="New objection about contracts"),
        )
        db.commit()
        health = svc.org_company_health(db, world["org1"])
    assert health.fields["icp.common_objections"].freshness == "manually_flagged"
