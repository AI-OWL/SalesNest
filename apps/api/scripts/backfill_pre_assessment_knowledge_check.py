#!/usr/bin/env python3
"""
Step 4: pre-assessment knowledge-check backfill (quiz-only).

Dry-run (default): classify modules needing a trailing quiz — no DB writes,
no LLM calls.

  PYTHONPATH=../ai-orchestrator:../training-hub:. \\
    ./venv/bin/python scripts/backfill_pre_assessment_knowledge_check.py

Sample quizzes (LLM, no writes) — pick richness tiers automatically or by id:

  .../backfill_pre_assessment_knowledge_check.py --sample-quiz
  .../backfill_pre_assessment_knowledge_check.py --sample-quiz --module-id <uuid>

Execute (writes) — requires --limit; backs up block_flow + block snapshot first:

  .../backfill_pre_assessment_knowledge_check.py --execute --limit 3
  .../backfill_pre_assessment_knowledge_check.py --execute --limit 3 --module-id <uuid> ...
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

for extra in (BACKEND_ROOT / "../ai-orchestrator", BACKEND_ROOT / "../training-hub"):
    p = str(extra.resolve())
    if p not in sys.path:
        sys.path.insert(0, p)

from sqlalchemy.orm import joinedload  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import get_db_session  # noqa: E402
from app.features.hatch_courses.course_pedagogy import (  # noqa: E402
    ensure_pre_assessment_practice,
)
from app.features.hatch_courses.pre_assessment_knowledge_check import (  # noqa: E402
    BACKFILL_SKIP_ALREADY_OK,
    BACKFILL_SKIP_NO_ASSESSMENT,
    BACKFILL_SKIP_NO_CONTENT,
    BACKFILL_TARGET,
    PRE_ASSESSMENT_TAUGHT_POINTS_KEY,
    classify_pre_assessment_backfill_target,
    condense_module_taught_points,
)
from app.models.hatch_module_content_blocks import (  # noqa: E402
    HatchModuleContentBlock,
    clamp_hatch_block_title,
)
from app.models.hatch_modules import HatchModule  # noqa: E402

BACKUP_DIR = BACKEND_ROOT / "scripts" / "backups" / "pre_assessment_knowledge_check"


def _block_dicts(blocks: list) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for b in blocks:
        content = getattr(b, "content", None)
        out.append(
            {
                "id": str(getattr(b, "id", "") or ""),
                "block_type": getattr(b, "block_type", None),
                "title": getattr(b, "title", None),
                "content": content if isinstance(content, dict) else (content or {}),
                "order_index": getattr(b, "order_index", None),
            }
        )
    return out


def _load_targets(
    *,
    module_ids: Optional[Sequence[str]] = None,
) -> List[Dict[str, Any]]:
    id_filter = {str(x).strip() for x in (module_ids or []) if str(x).strip()}
    rows: List[Dict[str, Any]] = []
    with get_db_session() as db:
        q = db.query(HatchModule).options(joinedload(HatchModule.content_blocks))
        if id_filter:
            q = q.filter(HatchModule.id.in_([UUID(x) for x in id_filter]))
        mods = q.order_by(HatchModule.updated_at.desc()).all()
        for m in mods:
            blocks = list(m.content_blocks or [])
            classified = classify_pre_assessment_backfill_target(
                block_flow=list(m.block_flow or []),
                content_blocks=blocks,
            )
            row: Dict[str, Any] = {
                "id": str(m.id),
                "course_id": str(m.course_id),
                "title": m.title or "Untitled",
                "description": (m.description or "")[:800],
                "module_metadata": (
                    dict(m.module_metadata)
                    if isinstance(m.module_metadata, dict)
                    else {}
                ),
                **classified,
            }
            if classified["status"] == BACKFILL_TARGET:
                block_dicts = _block_dicts(blocks)
                flow = list(classified.get("flow") or [])
                proposed = ensure_pre_assessment_practice(list(flow), practice_type="quiz")
                points = condense_module_taught_points(block_dicts)
                row["content_blocks"] = block_dicts
                row["taught_points"] = points
                row["taught_points_count"] = len(points)
                row["flow_before"] = flow
                row["flow_after"] = proposed
                row["flow_before_tail"] = flow[-6:]
                row["flow_after_tail"] = proposed[-6:]
                row["practice_block"] = "quiz"
            rows.append(row)
    return rows


def _pick_sample_targets(targets: List[Dict[str, Any]], n: int = 3) -> List[Dict[str, Any]]:
    """Prefer one rich (≥24 pts), one mid, one thin (Company DNA / ≤12 pts)."""
    if not targets:
        return []
    ranked = sorted(
        targets,
        key=lambda r: (-int(r.get("taught_points_count") or 0), r.get("title") or ""),
    )
    rich = next((r for r in ranked if int(r.get("taught_points_count") or 0) >= 24), None)
    thin = next(
        (
            r
            for r in reversed(ranked)
            if "company dna" in (r.get("title") or "").lower()
            or int(r.get("taught_points_count") or 0) <= 12
        ),
        None,
    )
    mid = next(
        (
            r
            for r in ranked
            if r is not rich
            and r is not thin
            and 13 <= int(r.get("taught_points_count") or 0) <= 23
        ),
        None,
    )
    picked: List[Dict[str, Any]] = []
    for cand in (rich, mid, thin):
        if cand and cand not in picked:
            picked.append(cand)
    for r in ranked:
        if len(picked) >= n:
            break
        if r not in picked:
            picked.append(r)
    return picked[:n]


def _quiz_questions_for_print(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    qs = payload.get("questions") if isinstance(payload, dict) else None
    if not isinstance(qs, list):
        return []
    out: List[Dict[str, Any]] = []
    for i, q in enumerate(qs, 1):
        if not isinstance(q, dict):
            continue
        opts = q.get("options") if isinstance(q.get("options"), list) else []
        out.append(
            {
                "n": i,
                "question": q.get("question"),
                "options": opts,
                "correct_answer": q.get("correct_answer"),
                "explanation": q.get("explanation"),
            }
        )
    return out


async def _generate_quiz_payload(row: Dict[str, Any]) -> Dict[str, Any]:
    from app.features.hatch_courses.ai_content_generator import generate_single_screen

    api_key = (settings.OPENAI_API_KEY or "").strip()
    if not api_key:
        raise SystemExit("OPENAI_API_KEY missing — cannot generate quiz samples")

    points = list(row.get("taught_points") or [])
    flow_after = list(row.get("flow_after") or ensure_pre_assessment_practice(list(row.get("flow_before") or []), practice_type="quiz"))
    insert_at = row.get("insertion_index")
    if insert_at is None and "module_assessment" in flow_after:
        insert_at = flow_after.index("module_assessment") - 1
    insert_at = int(insert_at or 0)

    meta = dict(row.get("module_metadata") or {})
    meta[PRE_ASSESSMENT_TAUGHT_POINTS_KEY] = points[:24]

    brief = {
        "topic": f"Knowledge check: {row.get('title') or 'this module'}",
        "key_points": points[:8],
        "purpose": "Trailing pre-assessment quiz grounded in taught module points.",
    }
    preceding = "\n".join(
        f"- {p}" for p in points[:10]
    ) or "Prior screens covered this module's core lessons."

    payload = await generate_single_screen(
        api_key=api_key,
        block_type="quiz",
        brief=brief,
        company_context="",
        module_title=str(row.get("title") or ""),
        module_description=str(row.get("description") or ""),
        block_flow=flow_after,
        block_index=insert_at,
        module_metadata=meta,
        preceding_context=preceding,
        taught_points=points,
    )
    return payload if isinstance(payload, dict) else {}


def _print_sample(row: Dict[str, Any], payload: Dict[str, Any]) -> None:
    print(f"\n{'=' * 72}")
    print(f"SAMPLE QUIZ — {row['title']}")
    print(f"module_id: {row['id']}")
    print(
        f"richness: taught_points={row.get('taught_points_count')} "
        f"content_blocks={row.get('content_block_count')}"
    )
    print(f"insertion_index: {row.get('insertion_index')}")
    print(f"flow_before_tail: {row.get('flow_before_tail')}")
    print(f"flow_after_tail:  {row.get('flow_after_tail')}")
    print("\n--- TAUGHT POINTS FED INTO GENERATION ---")
    for i, p in enumerate(row.get("taught_points") or [], 1):
        print(f"  {i}. {p}")
    print("\n--- GENERATED QUESTIONS ---")
    questions = _quiz_questions_for_print(payload)
    if not questions:
        print("  (no questions in payload)")
        print(json.dumps(payload, indent=2, default=str)[:2000])
        return
    for q in questions:
        print(f"\n  Q{q['n']}: {q['question']}")
        for oi, opt in enumerate(q.get("options") or []):
            mark = "✓" if oi == q.get("correct_answer") else " "
            print(f"    [{mark}] {oi}. {opt}")
        if q.get("explanation"):
            print(f"    why: {q['explanation']}")


def _write_backup(row: Dict[str, Any], *, stamp: str) -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    path = BACKUP_DIR / f"{stamp}_{row['id']}.json"
    payload = {
        "backed_up_at": stamp,
        "module_id": row["id"],
        "course_id": row.get("course_id"),
        "title": row.get("title"),
        "original_block_flow": list(row.get("flow_before") or []),
        "proposed_block_flow": list(row.get("flow_after") or []),
        "original_content_blocks": list(row.get("content_blocks") or []),
        "module_metadata": dict(row.get("module_metadata") or {}),
        "taught_points": list(row.get("taught_points") or []),
    }
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    return path


def _persist_quiz_for_module(row: Dict[str, Any], quiz_payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Insert trailing quiz content block + update block_flow / metadata.
    Assumes flow types currently match content_blocks (validated by caller).
    """
    module_id = UUID(row["id"])
    flow_before = list(row.get("flow_before") or [])
    flow_after = list(row.get("flow_after") or ensure_pre_assessment_practice(flow_before, practice_type="quiz"))
    points = list(row.get("taught_points") or [])

    with get_db_session() as db:
        module = (
            db.query(HatchModule)
            .options(joinedload(HatchModule.content_blocks))
            .filter(HatchModule.id == module_id)
            .one()
        )
        # Re-check idempotency under write lock of this session.
        classified = classify_pre_assessment_backfill_target(
            block_flow=list(module.block_flow or []),
            content_blocks=list(module.content_blocks or []),
        )
        if classified["status"] != BACKFILL_TARGET:
            return {
                "module_id": row["id"],
                "title": row["title"],
                "written": False,
                "reason": f"no longer a target ({classified['status']})",
            }

        blocks = sorted(module.content_blocks or [], key=lambda b: b.order_index or 0)
        assess = next((b for b in blocks if b.block_type == "module_assessment"), None)
        if assess is None:
            return {
                "module_id": row["id"],
                "title": row["title"],
                "written": False,
                "reason": "no module_assessment content block",
            }

        insert_order = int(assess.order_index)
        # Shift assessment + everything after it up by 1.
        for b in sorted(
            [x for x in blocks if int(x.order_index or 0) >= insert_order],
            key=lambda x: int(x.order_index or 0),
            reverse=True,
        ):
            b.order_index = int(b.order_index or 0) + 1

        title = clamp_hatch_block_title(
            f"Knowledge check: {module.title or 'module'}"
        ) or "Knowledge check"
        content = dict(quiz_payload) if isinstance(quiz_payload, dict) else {}
        new_block = HatchModuleContentBlock(
            module_id=module.id,
            block_type="quiz",
            order_index=insert_order,
            title=title,
            content=content,
        )
        db.add(new_block)

        module.block_flow = list(flow_after)
        meta = dict(module.module_metadata) if isinstance(module.module_metadata, dict) else {}
        if points:
            meta[PRE_ASSESSMENT_TAUGHT_POINTS_KEY] = points[:24]
        meta["_pre_assessment_backfill"] = {
            "at": datetime.now(timezone.utc).isoformat(),
            "practice_block": "quiz",
            "previous_block_flow": flow_before,
        }
        module.module_metadata = meta
        db.flush()
        return {
            "module_id": row["id"],
            "title": row["title"],
            "written": True,
            "quiz_block_id": str(new_block.id),
            "quiz_order_index": insert_order,
            "flow_after_tail": flow_after[-6:],
            "taught_points_count": len(points),
        }


def _run_dry_run(targets: List[Dict[str, Any]], all_rows: List[Dict[str, Any]]) -> int:
    by_status = Counter(r["status"] for r in all_rows)
    shells = [r for r in all_rows if r["status"] == BACKFILL_SKIP_NO_CONTENT]

    print("Pre-assessment knowledge-check backfill — DRY RUN (quiz-only, no writes)")
    print("=" * 72)
    print(f"total_modules={len(all_rows)}")
    for status, count in sorted(by_status.items(), key=lambda x: (-x[1], x[0])):
        print(f"  {status}: {count}")

    print(
        f"\nSKIPPED — no content generated yet ({len(shells)}) — "
        "eligible once lessons exist:"
    )
    for r in shells:
        print(
            f"  - {r['title'][:56]!r} id={r['id']} "
            f"status={BACKFILL_SKIP_NO_CONTENT}"
        )

    already = by_status.get(BACKFILL_SKIP_ALREADY_OK, 0)
    no_assess = by_status.get(BACKFILL_SKIP_NO_ASSESSMENT, 0)
    print(
        f"\nAlso skipped: already_ok={already}, no_assessment={no_assess}. "
        f"Step 4 write scope = {len(targets)} modules "
        f"(shells excluded: {len(shells)})."
    )

    print(f"\n{'=' * 72}")
    print(f"QUIZ-ONLY DRY-RUN — {len(targets)} backfill targets (no writes)")
    print("=" * 72)
    for i, r in enumerate(targets, 1):
        print(f"\n--- [{i}/{len(targets)}] {r['title']} ---")
        print(f"module_id: {r['id']}")
        print(
            f"grounding: taught_points={r.get('taught_points_count')} "
            f"content_blocks={r.get('content_block_count')}"
        )
        print("practice_block: quiz")
        print(f"insertion_index: {r.get('insertion_index')}")
        print(f"flow_before_tail: {r.get('flow_before_tail')}")
        print(f"flow_after_tail:  {r.get('flow_after_tail')}")

    print(f"\n{'=' * 72}")
    print(f"JSON SUMMARY ({len(targets)} targets)")
    print(
        json.dumps(
            [
                {
                    "module_id": r["id"],
                    "title": r["title"],
                    "practice_block": "quiz",
                    "taught_points_count": r.get("taught_points_count"),
                    "content_block_count": r.get("content_block_count"),
                    "insertion_index": r.get("insertion_index"),
                    "flow_before_tail": r.get("flow_before_tail"),
                    "flow_after_tail": r.get("flow_after_tail"),
                }
                for r in targets
            ],
            indent=2,
        )
    )
    print("\nDRY RUN COMPLETE — no database writes performed.")
    return 0


async def _run_sample_quiz(targets: List[Dict[str, Any]]) -> int:
    print("SAMPLE QUIZ GENERATION (LLM, no database writes)")
    print("=" * 72)
    print(f"Generating for {len(targets)} module(s)…")
    for row in targets:
        try:
            payload = await _generate_quiz_payload(row)
            _print_sample(row, payload)
        except Exception as exc:
            print(f"\nERROR generating quiz for {row.get('title')} ({row.get('id')}): {exc}")
    print(f"\n{'=' * 72}")
    print("SAMPLE GENERATION COMPLETE — no database writes performed.")
    return 0


async def _run_execute(targets: List[Dict[str, Any]]) -> int:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    print(f"EXECUTE — writing trailing quiz for {len(targets)} module(s)")
    print(f"backup_dir: {BACKUP_DIR}")
    print("=" * 72)

    written: List[Dict[str, Any]] = []
    for row in targets:
        backup_path = _write_backup(row, stamp=stamp)
        print(f"\n→ {row['title']} ({row['id']})")
        print(f"  backup: {backup_path}")
        try:
            payload = await _generate_quiz_payload(row)
            result = _persist_quiz_for_module(row, payload)
            written.append({**result, "backup": str(backup_path)})
            if result.get("written"):
                print(
                    f"  WRITTEN quiz_block_id={result.get('quiz_block_id')} "
                    f"order_index={result.get('quiz_order_index')} "
                    f"taught_points={result.get('taught_points_count')}"
                )
                print(f"  flow_after_tail: {result.get('flow_after_tail')}")
            else:
                print(f"  SKIPPED: {result.get('reason')}")
        except Exception as exc:
            written.append(
                {
                    "module_id": row["id"],
                    "title": row["title"],
                    "written": False,
                    "error": f"{type(exc).__name__}: {exc}",
                    "backup": str(backup_path),
                }
            )
            print(f"  ERROR: {type(exc).__name__}: {exc}")

    print(f"\n{'=' * 72}")
    print("EXECUTE SUMMARY")
    print(json.dumps(written, indent=2, default=str))
    ok = [w for w in written if w.get("written")]
    print(
        f"\nWrote {len(ok)}/{len(targets)} modules. "
        "Holding here — do not run further batches until you check these in the app."
    )
    return 0 if len(ok) == len(targets) else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--sample-quiz",
        action="store_true",
        help="Generate real 5-question quizzes for sample targets (no writes).",
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="Write trailing quiz + block_flow for --limit modules (backs up first).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Max modules to write when using --execute (required, e.g. 3).",
    )
    parser.add_argument(
        "--module-id",
        action="append",
        default=[],
        help="Restrict to specific module UUID(s). Repeatable.",
    )
    args = parser.parse_args()

    if args.execute and args.sample_quiz:
        print("ERROR: use either --sample-quiz or --execute, not both.")
        return 2
    if args.execute and int(args.limit or 0) < 1:
        print("ERROR: --execute requires --limit N (e.g. --limit 3).")
        return 2

    all_rows = _load_targets(module_ids=args.module_id or None)
    targets = [r for r in all_rows if r["status"] == BACKFILL_TARGET]

    if args.module_id and not targets:
        print("ERROR: none of the provided --module-id values are current backfill targets.")
        return 2

    if args.sample_quiz:
        sample = (
            targets
            if args.module_id
            else _pick_sample_targets(targets, n=3)
        )
        return asyncio.run(_run_sample_quiz(sample))

    if args.execute:
        to_write = targets[: int(args.limit)]
        if args.module_id:
            # Preserve caller order of --module-id when possible.
            by_id = {r["id"]: r for r in targets}
            ordered = [by_id[i] for i in args.module_id if i in by_id]
            to_write = ordered[: int(args.limit)]
        if not to_write:
            print("ERROR: no targets to write.")
            return 2
        return asyncio.run(_run_execute(to_write))

    return _run_dry_run(targets, all_rows)


if __name__ == "__main__":
    raise SystemExit(main())
