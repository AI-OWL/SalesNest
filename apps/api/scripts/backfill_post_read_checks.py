#!/usr/bin/env python3
"""
Feature 1 backfill: nest postReadCheck onto read blocks missing the pack.

Safety:
  - Only merges JSONB on existing block rows (UUIDs unchanged).
  - Skips modules with any in_progress hatch_module_progress by default.
  - Dry-run by default; --execute requires --limit (module count).

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/backfill_post_read_checks.py

  # Pilot: pick 3 mixed modules, generate + write
  .../backfill_post_read_checks.py --execute --limit 3 --pick-mixed

  # Next batches (re-checks in-progress each run)
  .../backfill_post_read_checks.py --execute --limit 5
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

for extra in (BACKEND_ROOT / "../ai-orchestrator", BACKEND_ROOT / "../training-hub"):
    p = str(extra.resolve())
    if p not in sys.path:
        sys.path.insert(0, p)

env_path = BACKEND_ROOT / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

os.environ.setdefault("HATCH_POST_READ_CHECK_STRICT", "0")
os.environ.pop("PYTEST_CURRENT_TEST", None)

from sqlalchemy import text  # noqa: E402
from sqlalchemy.orm import joinedload  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import get_db_session  # noqa: E402
from app.features.hatch_courses.post_read_check_generation import (  # noqa: E402
    extract_read_lesson_text,
    generate_post_read_check_for_read,
    is_read_block_type,
    merge_post_read_check_into_payload,
    validate_post_read_check,
)
from app.models.hatch_courses import HatchCourse  # noqa: E402
from app.models.hatch_module_content_blocks import HatchModuleContentBlock  # noqa: E402
from app.models.hatch_modules import HatchModule  # noqa: E402

BACKUP_DIR = BACKEND_ROOT / "scripts" / "backups" / "post_read_checks"
OUTPUT_DIR = BACKEND_ROOT / "scripts" / "output"

# Explicitly excluded (stale in-progress at planning time).
DEFAULT_EXCLUDE_MODULE_IDS = {
    "8270999e-20a7-4e8d-b69c-c211dc2e2577",  # coughlin … / Company DNA
    "3f87bce1-8f77-4d37-8296-54975ac53da2",  # coughlin … / Your Role and Impact
    "dd15b345-d73d-413e-96f9-d8ec022b100c",  # salesnest_new_hire / Understanding Your ICP
}


def _has_post_read_check(content: Any) -> bool:
    if not isinstance(content, dict):
        return False
    if isinstance(content.get("postReadCheck"), dict):
        return True
    payload = content.get("payload")
    return isinstance(payload, dict) and isinstance(payload.get("postReadCheck"), dict)


def _lesson_title(block: HatchModuleContentBlock) -> str:
    title = (block.title or "").strip()
    if title:
        return title
    content = block.content if isinstance(block.content, dict) else {}
    for key in ("title", "topic", "label"):
        v = content.get(key)
        if isinstance(v, str) and v.strip():
            return v.strip()
    payload = content.get("payload")
    if isinstance(payload, dict):
        for key in ("title", "topic", "label"):
            v = payload.get(key)
            if isinstance(v, str) and v.strip():
                return v.strip()
    return str(block.block_type or "read")


def _in_progress_module_ids(db) -> Set[str]:
    rows = db.execute(
        text(
            """
            SELECT DISTINCT module_id::text
            FROM hatch_module_progress
            WHERE status = 'in_progress'
              AND completed_at IS NULL
            """
        )
    ).fetchall()
    return {r[0] for r in rows if r[0]}


def _company_context(course: Optional[HatchCourse], module: HatchModule) -> str:
    parts: List[str] = []
    if course and course.title:
        parts.append(f"Course: {course.title}")
    if course and course.description:
        parts.append(str(course.description)[:800])
    if module.description:
        parts.append(str(module.description)[:800])
    return "\n".join(parts)


def _load_eligible_modules(
    *,
    exclude_ids: Set[str],
    only_ids: Optional[Set[str]] = None,
    skip_in_progress: bool = True,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    meta: Dict[str, Any] = {
        "in_progress_modules": [],
        "excluded_explicit": sorted(exclude_ids),
    }
    out: List[Dict[str, Any]] = []
    with get_db_session() as db:
        active = _in_progress_module_ids(db) if skip_in_progress else set()
        meta["in_progress_modules"] = sorted(active)
        meta["in_progress_count"] = len(active)

        q = db.query(HatchModule).options(
            joinedload(HatchModule.content_blocks),
            joinedload(HatchModule.course),
        )
        if only_ids:
            q = q.filter(HatchModule.id.in_([UUID(x) for x in only_ids]))
        mods = q.order_by(HatchModule.updated_at.desc()).all()

        for m in mods:
            mid = str(m.id)
            if mid in exclude_ids:
                continue
            if skip_in_progress and mid in active:
                continue
            course = getattr(m, "course", None)
            reads: List[Dict[str, Any]] = []
            empty_extract = 0
            for b in sorted(m.content_blocks or [], key=lambda x: x.order_index or 0):
                if not is_read_block_type(str(b.block_type or "")):
                    continue
                content = b.content if isinstance(b.content, dict) else {}
                if _has_post_read_check(content):
                    continue
                lesson_text = extract_read_lesson_text(content)
                if not lesson_text.strip():
                    empty_extract += 1
                reads.append(
                    {
                        "block_id": str(b.id),
                        "block_type": b.block_type,
                        "order_index": b.order_index,
                        "title": _lesson_title(b),
                        "content": content,
                        "lesson_text_chars": len(lesson_text.strip()),
                        "empty_extract": not bool(lesson_text.strip()),
                    }
                )
            if not reads:
                continue
            out.append(
                {
                    "module_id": mid,
                    "course_id": str(m.course_id),
                    "course_title": (course.title if course else "") or "",
                    "module_title": m.title or "Untitled",
                    "read_count": len(reads),
                    "empty_extract_count": empty_extract,
                    "reads": reads,
                    "company_context": _company_context(course, m),
                }
            )
    return out, meta


def _pick_mixed(modules: List[Dict[str, Any]], n: int = 3) -> List[Dict[str, Any]]:
    """Prefer one large (≈13 reads), one mid, one small."""
    if not modules:
        return []
    ranked = sorted(modules, key=lambda r: (-int(r["read_count"]), r["module_title"]))
    large = next((r for r in ranked if int(r["read_count"]) >= 10), None)
    small = next((r for r in reversed(ranked) if int(r["read_count"]) <= 3), None)
    mid = next(
        (
            r
            for r in ranked
            if r is not large
            and r is not small
            and 4 <= int(r["read_count"]) <= 8
        ),
        None,
    )
    picked: List[Dict[str, Any]] = []
    for cand in (large, mid, small):
        if cand and cand not in picked:
            picked.append(cand)
    for r in ranked:
        if len(picked) >= n:
            break
        if r not in picked:
            picked.append(r)
    return picked[:n]


def _backup_module(row: Dict[str, Any]) -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    path = BACKUP_DIR / f"{row['module_id']}_{stamp}.json"
    path.write_text(json.dumps(row, indent=2, default=str), encoding="utf-8")
    return path


async def _backfill_module(
    row: Dict[str, Any],
    *,
    api_key: str,
    semaphore: asyncio.Semaphore,
    write: bool,
) -> Dict[str, Any]:
    results: List[Dict[str, Any]] = []
    placeholder = 0

    async def _one(read: Dict[str, Any]) -> Dict[str, Any]:
        pack, from_ph = await generate_post_read_check_for_read(
            api_key=api_key,
            read_payload=read["content"],
            lesson_title=read["title"],
            module_title=row["module_title"],
            company_context=row.get("company_context") or "",
            semaphore=semaphore,
        )
        ok, reason = validate_post_read_check(pack)
        return {
            "block_id": read["block_id"],
            "title": read["title"],
            "from_placeholder": from_ph,
            "empty_extract": read["empty_extract"],
            "valid": ok,
            "reason": reason,
            "types": [
                (it.get("type") if isinstance(it, dict) else None)
                for it in (pack.get("items") or [])
            ],
            "pack": pack,
        }

    gen = await asyncio.gather(*[_one(r) for r in row["reads"]], return_exceptions=True)
    packs_by_block: Dict[str, Dict[str, Any]] = {}
    for item, read in zip(gen, row["reads"]):
        if isinstance(item, Exception):
            results.append(
                {
                    "block_id": read["block_id"],
                    "title": read["title"],
                    "error": str(item),
                    "from_placeholder": True,
                }
            )
            placeholder += 1
            continue
        results.append({k: v for k, v in item.items() if k != "pack"})
        if item.get("from_placeholder"):
            placeholder += 1
        packs_by_block[read["block_id"]] = item["pack"]

    wrote = 0
    if write and packs_by_block:
        with get_db_session() as db:
            for block_id, pack in packs_by_block.items():
                block = (
                    db.query(HatchModuleContentBlock)
                    .filter(HatchModuleContentBlock.id == UUID(block_id))
                    .one_or_none()
                )
                if not block:
                    continue
                content = block.content if isinstance(block.content, dict) else {}
                if _has_post_read_check(content):
                    continue
                # Merge onto the object learners actually see.
                if isinstance(content.get("payload"), dict) and not isinstance(
                    content.get("postReadCheck"), dict
                ):
                    # Prefer top-level postReadCheck for adapter consistency;
                    # also keep lesson fields intact.
                    merged = merge_post_read_check_into_payload(content, pack)
                else:
                    merged = merge_post_read_check_into_payload(content, pack)
                block.content = merged
                wrote += 1
            db.commit()

    return {
        "module_id": row["module_id"],
        "course_title": row["course_title"],
        "module_title": row["module_title"],
        "read_count": row["read_count"],
        "placeholder_count": placeholder,
        "wrote": wrote,
        "results": results,
        "learn_url": f"/hatch/learn/modules/{row['module_id']}",
    }


def _print_summary(modules: List[Dict[str, Any]], meta: Dict[str, Any]) -> None:
    reads = sum(int(m["read_count"]) for m in modules)
    empty = sum(int(m["empty_extract_count"]) for m in modules)
    print("Feature 1 postReadCheck backfill")
    print("=" * 72)
    print(f"in_progress modules right now: {meta.get('in_progress_count', 0)}")
    if meta.get("in_progress_modules"):
        for mid in meta["in_progress_modules"][:20]:
            print(f"  skip in_progress: {mid}")
    print(f"explicit excludes: {len(meta.get('excluded_explicit') or [])}")
    print(f"eligible modules: {len(modules)}  reads missing prc: {reads}")
    print(
        f"empty extract among eligible: {empty}/{reads} "
        f"({(100 * empty / reads) if reads else 0:.1f}%)"
    )
    hist = Counter(int(m["read_count"]) for m in modules)
    print("reads/module hist:", dict(sorted(hist.items())))


async def main() -> int:
    parser = argparse.ArgumentParser(description="Backfill Feature 1 postReadCheck packs")
    parser.add_argument("--execute", action="store_true", help="Write packs to DB")
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Max modules to process when generating/writing",
    )
    parser.add_argument(
        "--pick-mixed",
        action="store_true",
        help="Pick mixed sizes (large/mid/small) instead of first N",
    )
    parser.add_argument(
        "--module-id",
        action="append",
        default=[],
        help="Restrict to module id(s); can repeat",
    )
    parser.add_argument(
        "--include-in-progress",
        action="store_true",
        help="Do NOT skip modules with in_progress learners (dangerous)",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=8,
        help="LLM semaphore size (default 8, matches Phase 2a′)",
    )
    parser.add_argument(
        "--dry-run-extract-only",
        action="store_true",
        help="Only report extract empty rates; no LLM",
    )
    args = parser.parse_args()

    exclude = set(DEFAULT_EXCLUDE_MODULE_IDS)
    only = {str(x).strip() for x in args.module_id if str(x).strip()} or None
    modules, meta = _load_eligible_modules(
        exclude_ids=exclude,
        only_ids=only,
        skip_in_progress=not args.include_in_progress,
    )
    _print_summary(modules, meta)

    if args.dry_run_extract_only or (not args.execute and args.limit <= 0 and not only):
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        out = OUTPUT_DIR / "post_read_check_backfill_dryrun.json"
        out.write_text(
            json.dumps(
                {
                    "meta": meta,
                    "eligible_modules": len(modules),
                    "eligible_reads": sum(m["read_count"] for m in modules),
                    "empty_extract_reads": sum(m["empty_extract_count"] for m in modules),
                    "modules": [
                        {
                            "module_id": m["module_id"],
                            "course_title": m["course_title"],
                            "module_title": m["module_title"],
                            "read_count": m["read_count"],
                            "empty_extract_count": m["empty_extract_count"],
                        }
                        for m in modules
                    ],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"\nWrote {out}")
        print("DRY RUN COMPLETE — no LLM calls, no database writes.")
        return 0

    if args.execute and args.limit <= 0 and not only:
        print("ERROR: --execute requires --limit N (or --module-id).")
        return 2

    selected = list(modules)
    if args.pick_mixed:
        selected = _pick_mixed(modules, n=args.limit or 3)
    elif args.limit > 0:
        selected = modules[: args.limit]

    if not selected:
        print("No modules selected.")
        return 1

    print("\nSelected modules:")
    for m in selected:
        print(
            f"  {m['read_count']} reads | empty_extract={m['empty_extract_count']} | "
            f"{m['course_title'][:40]!r} / {m['module_title'][:40]!r} | {m['module_id']}"
        )

    api_key = (settings.OPENAI_API_KEY or "").strip()
    if not api_key:
        print("ERROR: OPENAI_API_KEY missing")
        return 2

    # Re-check in-progress immediately before writes.
    with get_db_session() as db:
        active_now = _in_progress_module_ids(db)
    blocked = [m for m in selected if m["module_id"] in active_now]
    if blocked and not args.include_in_progress:
        print("\nABORT — selected modules gained in_progress learners:")
        for m in blocked:
            print(f"  {m['module_id']} {m['module_title']}")
        return 3

    sem = asyncio.Semaphore(max(1, int(args.concurrency)))
    reports = []
    for m in selected:
        backup = _backup_module(
            {
                "module_id": m["module_id"],
                "course_title": m["course_title"],
                "module_title": m["module_title"],
                "reads": [
                    {
                        "block_id": r["block_id"],
                        "block_type": r["block_type"],
                        "title": r["title"],
                        "content": r["content"],
                    }
                    for r in m["reads"]
                ],
            }
        )
        print(f"\n→ {m['module_title']} (backup {backup.name})")
        report = await _backfill_module(
            m, api_key=api_key, semaphore=sem, write=bool(args.execute)
        )
        reports.append(report)
        print(
            f"  placeholders={report['placeholder_count']}/{report['read_count']} "
            f"wrote={report['wrote']} url={report['learn_url']}"
        )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = OUTPUT_DIR / f"post_read_check_backfill_{stamp}.json"
    out.write_text(
        json.dumps(
            {"executed": bool(args.execute), "reports": reports},
            indent=2,
            default=str,
        ),
        encoding="utf-8",
    )
    print(f"\nWrote {out}")
    if args.execute:
        print("\nReady for manual click-through:")
        for r in reports:
            print(f"  {r['module_title']}: {r['learn_url']}")
    else:
        print("LLM sample only — no database writes (pass --execute to persist).")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
