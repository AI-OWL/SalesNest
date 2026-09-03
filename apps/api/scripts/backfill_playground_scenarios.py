#!/usr/bin/env python3
"""
One-time backfill: generate playground scenario libraries for orgs that finished
onboarding but have no AI scenario cards yet.

Dry-run by default (lists affected orgs). Pass --execute to generate.

Usage (from apps/api):

  python scripts/backfill_playground_scenarios.py
  python scripts/backfill_playground_scenarios.py --execute
  python scripts/backfill_playground_scenarios.py --execute --sleep-seconds 2
  python scripts/backfill_playground_scenarios.py --org-id <uuid> --org-id <uuid>
  python scripts/backfill_playground_scenarios.py --org-id <uuid> --execute
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time
import uuid
from pathlib import Path
from typing import List, Optional, Tuple
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.bootstrap_paths import ensure_app_paths  # noqa: E402

ensure_app_paths()

from app.database import get_db_session  # noqa: E402
from app.features.auth.role_model import is_admin_role  # noqa: E402
from app.features.playground.service import (  # noqa: E402
    PlaygroundService,
    _profile_for_playground_hub,
    generate_playground_scenarios_if_needed,
)
from app.models.organizations import Organization  # noqa: E402
from app.models.profiles import Profile  # noqa: E402

_PLACEHOLDER_ORG_ID = uuid.UUID("a0000000-0000-0000-0000-000000000001")


def _org_onboarding_complete(db, org_id: UUID) -> bool:
    """True when the org admin (or any member if no admin) finished onboarding."""
    profiles = db.query(Profile).filter(Profile.organization_id == org_id).all()
    if not profiles:
        return False
    admins = [p for p in profiles if is_admin_role(p.role)]
    targets = admins if admins else profiles
    return any(bool(p.onboarding_completed) for p in targets)


def _evaluate_org(
    db,
    svc: PlaygroundService,
    org_id: UUID,
    org_name: Optional[str] = None,
) -> Tuple[Optional[Tuple[UUID, str, str]], Optional[str]]:
    """
    Apply onboarding-complete + empty-library checks.
    Returns ((org_id, name, hub_id), None) if eligible, else (None, skip_reason).
    """
    if org_id == _PLACEHOLDER_ORG_ID:
        return None, "placeholder org is excluded"

    name = (org_name or "").strip()
    if not name:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return None, "organization not found"
        name = (org.name or "").strip() or str(org_id)

    if not _org_onboarding_complete(db, org_id):
        return None, "onboarding not complete (no admin/member with onboarding_completed=True)"

    profile = _profile_for_playground_hub(org_id)
    hub_id = svc._hub_id_for_org(profile, org_id)
    if svc.org_has_playground_library(org_id, hub_id):
        return None, f"already has an active playground scenario library (hub={hub_id})"

    return (org_id, name, hub_id), None


def _find_candidate_orgs(
    *,
    org_ids: Optional[List[UUID]] = None,
) -> Tuple[List[Tuple[UUID, str, str]], List[Tuple[str, str]]]:
    """
    Return (candidates, skips) where skips are (org_id_display, reason).
    When org_ids is set, only those IDs are considered (still safety-checked).
    """
    svc = PlaygroundService()
    candidates: List[Tuple[UUID, str, str]] = []
    skips: List[Tuple[str, str]] = []

    with get_db_session() as db:
        if org_ids:
            seen: set[UUID] = set()
            for org_id in org_ids:
                if org_id in seen:
                    skips.append((str(org_id), "duplicate --org-id (already evaluated)"))
                    continue
                seen.add(org_id)
                candidate, reason = _evaluate_org(db, svc, org_id)
                if candidate:
                    candidates.append(candidate)
                else:
                    skips.append((str(org_id), reason or "did not meet backfill criteria"))
            return candidates, skips

        org_rows = (
            db.query(Organization.id, Organization.name)
            .filter(Organization.id != _PLACEHOLDER_ORG_ID)
            .order_by(Organization.created_at)
            .all()
        )
        for org_id, org_name in org_rows:
            candidate, _reason = _evaluate_org(db, svc, org_id, org_name)
            if candidate:
                candidates.append(candidate)

    return candidates, skips


async def _run_execute(
    candidates: List[Tuple[UUID, str, str]],
    *,
    sleep_seconds: float,
) -> int:
    failures = 0
    for i, (org_id, org_name, hub_id) in enumerate(candidates, start=1):
        print(f"[{i}/{len(candidates)}] Generating for {org_name} ({org_id}) hub={hub_id} ...")
        try:
            count = await generate_playground_scenarios_if_needed(org_id)
            if count is None:
                print("  skipped (library appeared before generation)")
            else:
                print(f"  success — {count} scenario card(s)")
        except Exception as exc:
            failures += 1
            print(f"  failed — {exc}", file=sys.stderr)
        if i < len(candidates) and sleep_seconds > 0:
            time.sleep(sleep_seconds)
    return failures


def _parse_org_ids(raw: Optional[List[str]]) -> Tuple[Optional[List[UUID]], List[Tuple[str, str]]]:
    if not raw:
        return None, []
    parsed: List[UUID] = []
    skips: List[Tuple[str, str]] = []
    for value in raw:
        try:
            parsed.append(UUID(str(value).strip()))
        except ValueError:
            skips.append((str(value), "invalid UUID"))
    return parsed, skips


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Backfill playground scenario libraries for orgs missing AI cards"
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="Actually generate scenarios (default is dry-run only)",
    )
    parser.add_argument(
        "--sleep-seconds",
        type=float,
        default=1.5,
        help="Pause between orgs when executing (default: 1.5)",
    )
    parser.add_argument(
        "--org-id",
        action="append",
        dest="org_ids",
        metavar="UUID",
        help="Restrict to this organization UUID (repeatable; still applies safety checks)",
    )
    args = parser.parse_args()

    requested_ids, parse_skips = _parse_org_ids(args.org_ids)
    candidates, eval_skips = _find_candidate_orgs(org_ids=requested_ids)
    skips = parse_skips + eval_skips

    if requested_ids is not None:
        print(
            f"Filtered to {len(requested_ids)} requested org-id(s); "
            f"{len(candidates)} eligible after safety checks.\n"
        )
    else:
        print(
            f"Found {len(candidates)} org(s) with completed onboarding "
            f"and empty scenario library:\n"
        )

    for org_id, org_name, hub_id in candidates:
        print(f"  - {org_name}  id={org_id}  hub={hub_id}")

    if skips:
        print("\nSkipped:")
        for org_id, reason in skips:
            print(f"  - {org_id}: {reason}")

    if not args.execute:
        print("\nDry-run only — re-run with --execute to generate scenarios.")
        return 0

    if not candidates:
        print("\nNothing to execute.")
        return 0

    print(f"\nExecuting generation for {len(candidates)} org(s) ...\n")
    failures = asyncio.run(
        _run_execute(candidates, sleep_seconds=max(0.0, float(args.sleep_seconds)))
    )
    if failures:
        print(f"\nFinished with {failures} failure(s).", file=sys.stderr)
        return 1
    print("\nAll orgs processed successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
