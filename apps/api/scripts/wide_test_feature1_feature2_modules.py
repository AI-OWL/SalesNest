#!/usr/bin/env python3
"""
Wide-test: create a dedicated course with 4 diverse modules and run full
ContentGenerator (Phase 1 → 2 → 2a′ postReadCheck → 2b knowledge_check → 3 DB).

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/wide_test_feature1_feature2_modules.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List
from uuid import UUID

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

env_path = ROOT / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

os.environ["HATCH_POST_READ_CHECK_STRICT"] = "0"
os.environ.pop("PYTEST_CURRENT_TEST", None)

# Prefer org that already has DNA / library courses (TorqueFleet / RoadWise).
DEFAULT_ORG_ID = "2ab7f0a8-0847-4d2f-81a7-e16234b8865f"

MODULES_SPEC = [
    {
        "title": "ICP pains that create urgency",
        "description": (
            "Teach what an ICP pain is vs a preference: concrete operational "
            "problems with felt cost (missed SLAs, lost candidates, evening panels). "
            "Definitional + examples. Company: HarborFlow interview scheduling."
        ),
        "lessons": 2,
    },
    {
        "title": "Opening with buyer relevance",
        "description": (
            "Teach the three-beat HarborFlow open: specific observation, cost of "
            "slow panels, permission to explore. Sequence-heavy pitch skill — never "
            "lead with features or ROI first."
        ),
        "lessons": 2,
    },
    {
        "title": "We're happy with Greenhouse",
        "description": (
            "Objection handling: acknowledge the ATS, isolate scheduling friction, "
            "position HarborFlow beside (not replacing) the system of record."
        ),
        "lessons": 2,
    },
    {
        "title": "Next-step language that sticks",
        "description": (
            "Closing / next-step skill: calendar holds beat vague follow-ups. Name "
            "owner and time window. Sequence of commitment language."
        ),
        "lessons": 2,
    },
]


def _create_course_and_modules(org_id: UUID) -> Dict[str, Any]:
    from app.database import get_db_session
    from app.features.hatch_courses.course_pedagogy import (
        PEDAGOGY_MARKER,
        build_module_block_flow,
    )
    from app.models.hatch_courses import HatchCourse
    from app.models.hatch_modules import HatchModule

    with get_db_session() as db:
        course = HatchCourse(
            organization_id=org_id,
            title="Wide Test F1+F2 (Stage 5)",
            description=(
                "Manual wide-test course for Feature 1 post-read checks + "
                "Feature 2 knowledge_check. Safe to regenerate."
            ),
            status="draft",
            is_active=True,
        )
        db.add(course)
        db.flush()

        module_rows = []
        for i, spec in enumerate(MODULES_SPEC):
            flow = build_module_block_flow(
                spec["lessons"], module_title=spec["title"]
            )
            mod = HatchModule(
                course_id=course.id,
                title=spec["title"],
                description=spec["description"],
                order_index=i + 1,
                is_required=True,
                has_milestone_call=True,
                block_flow=flow,
                module_metadata={
                    "pedagogy": PEDAGOGY_MARKER,
                    "wide_test": True,
                    "lesson_topics": [
                        f"{spec['title']} — core concept",
                        f"{spec['title']} — examples / application",
                        f"{spec['title']} — good vs weak examples",
                    ],
                },
                status="draft",
            )
            db.add(mod)
            db.flush()
            module_rows.append(
                {
                    "id": str(mod.id),
                    "title": mod.title,
                    "order_index": mod.order_index,
                    "block_flow": list(flow),
                }
            )

        db.commit()
        return {
            "course_id": str(course.id),
            "organization_id": str(org_id),
            "title": course.title,
            "modules": module_rows,
        }


async def _generate_all(course_id: UUID, org_id: UUID) -> Dict[str, Any]:
    from app.features.hatch_courses.ai_content_generator import ContentGenerator

    gen = ContentGenerator(course_id, org_id)
    return await gen.generate_content(module_id=None, include_videos=False)


def _inspect_course(course_id: str) -> Dict[str, Any]:
    from app.database import get_db_session
    from sqlalchemy import text

    with get_db_session() as db:
        mods = db.execute(
            text(
                """
                SELECT m.id::text, m.title, m.order_index, m.block_flow,
                       m.status, m.module_metadata
                FROM hatch_modules m
                WHERE m.course_id = :cid
                ORDER BY m.order_index
                """
            ),
            {"cid": course_id},
        ).fetchall()

        out_mods = []
        for m in mods:
            mid, title, order_index, flow, status, meta = m
            blocks = db.execute(
                text(
                    """
                    SELECT id::text, block_type, order_index, title, content
                    FROM hatch_module_content_blocks
                    WHERE module_id = :mid
                    ORDER BY order_index
                    """
                ),
                {"mid": mid},
            ).fetchall()

            read_prc = []
            kc_info = None
            for b in blocks:
                bid, btype, oidx, btitle, content = b
                payload = content if isinstance(content, dict) else {}
                if str(btype).startswith("read") or btype == "read":
                    prc = payload.get("postReadCheck")
                    if isinstance(prc, dict):
                        items = prc.get("items") or []
                        read_prc.append(
                            {
                                "block_id": bid,
                                "order_index": oidx,
                                "title": btitle,
                                "prc_items": len(items) if isinstance(items, list) else 0,
                                "prc_types": [
                                    it.get("type")
                                    for it in items
                                    if isinstance(it, dict)
                                ]
                                if isinstance(items, list)
                                else [],
                                "placeholder_taught": any(
                                    str((it or {}).get("taughtPoint") or "").startswith(
                                        "Placeholder"
                                    )
                                    for it in (items if isinstance(items, list) else [])
                                ),
                            }
                        )
                if btype == "knowledge_check":
                    items = payload.get("items") or []
                    kc_info = {
                        "block_id": bid,
                        "order_index": oidx,
                        "item_count": len(items) if isinstance(items, list) else 0,
                        "types": [
                            it.get("type")
                            for it in items
                            if isinstance(it, dict)
                        ]
                        if isinstance(items, list)
                        else [],
                        "title": payload.get("title"),
                        "placeholder_taught": any(
                            str((it or {}).get("taughtPoint") or "").startswith(
                                "Placeholder"
                            )
                            for it in (items if isinstance(items, list) else [])
                        ),
                    }
                if btype == "quiz":
                    qs = payload.get("questions") or []
                    kc_info = {
                        "block_id": bid,
                        "order_index": oidx,
                        "legacy_quiz": True,
                        "question_count": len(qs) if isinstance(qs, list) else 0,
                    }

            flow_list = list(flow) if isinstance(flow, list) else []
            out_mods.append(
                {
                    "id": mid,
                    "title": title,
                    "order_index": order_index,
                    "status": status,
                    "block_flow": flow_list,
                    "block_flow_tail": flow_list[-6:],
                    "content_block_count": len(blocks),
                    "content_block_types": [b[1] for b in blocks],
                    "post_read_checks": read_prc,
                    "knowledge_check": kc_info,
                    "taught_points_count": len(
                        (meta or {}).get("_pre_assessment_taught_points") or []
                    )
                    if isinstance(meta, dict)
                    else 0,
                }
            )

        return {"course_id": course_id, "modules": out_mods}


async def main() -> int:
    org_env = (os.environ.get("WIDE_TEST_ORG_ID") or DEFAULT_ORG_ID).strip()
    org_id = UUID(org_env)

    print("Creating wide-test course + 4 modules…")
    created = _create_course_and_modules(org_id)
    print(f"  course_id={created['course_id']}")
    for m in created["modules"]:
        print(f"  module {m['order_index']}: {m['title']}")
        print(f"    flow_tail={m['block_flow'][-6:]}")

    print("\nRunning full ContentGenerator (all modules)…")
    result = await _generate_all(UUID(created["course_id"]), org_id)
    print("generate_content result:", json.dumps(result, default=str)[:500])

    print("\nInspecting persisted packs…")
    inspected = _inspect_course(created["course_id"])
    for m in inspected["modules"]:
        print(f"\n## {m['title']}")
        print(f"  status={m['status']} blocks={m['content_block_count']}")
        print(f"  flow_tail={m['block_flow_tail']}")
        print(f"  block_types={m['content_block_types']}")
        print(f"  taught_points={m['taught_points_count']}")
        for prc in m["post_read_checks"]:
            print(
                f"  postReadCheck @ {prc['order_index']}: "
                f"n={prc['prc_items']} types={prc['prc_types']} "
                f"placeholder={prc['placeholder_taught']}"
            )
        print(f"  knowledge_check={m['knowledge_check']}")

    out = ROOT / "scripts" / "output" / "wide_test_f1_f2_modules.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "created": created,
        "generate_result": result,
        "inspected": inspected,
        "learn_urls": [
            f"/hatch/learn/modules/{m['id']}" for m in inspected["modules"]
        ],
    }
    out.write_text(json.dumps(payload, indent=2, default=str))
    print(f"\nWrote {out}")
    print("\nReady for manual click-through:")
    for m in inspected["modules"]:
        print(f"  {m['title']}: /hatch/learn/modules/{m['id']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
