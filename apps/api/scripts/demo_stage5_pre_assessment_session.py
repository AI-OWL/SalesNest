#!/usr/bin/env python3
"""
Stage 5 demo: generate one real Feature 2 knowledge_check session
(5–7 mixed checkpoint items) grounded on sample taught points.

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/demo_stage5_pre_assessment_session.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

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

COMPANY = (
    "COMPANY: HarborFlow\n"
    "INDUSTRY: recruiting / interview scheduling\n"
    "PRODUCT: AI-assisted interview scheduling for high-volume eng hiring"
)

TAUGHT_POINTS = [
    "An ICP pain is a concrete operational problem with felt cost — not a vague preference.",
    "Strong HarborFlow open: specific observation, cost of slow panels, permission to explore.",
    "Recruiters feel chaos; hiring managers own offer-accept risk.",
    "HarborFlow sits beside the ATS — it does not replace the system of record.",
    "Invite the hiring manager to a 15-minute panel-friction debrief, not a full product demo.",
    "Qualify need before budget theater when staffing high-volume eng roles.",
    "Next-step language must be concrete (calendar hold beats 'I'll send something').",
    "Panel orchestration beats calendar-only tools for multi-interviewer scheduling.",
]


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing")
        return 1

    from app.features.hatch_courses.course_pedagogy import (
        ensure_pre_assessment_practice,
        has_trailing_pre_assessment_practice,
        trailing_knowledge_check_quiz_index,
    )
    from app.features.hatch_courses.pre_assessment_session_generation import (
        generate_pre_assessment_session_for_module,
        pick_module_session_types,
        pick_pre_assessment_item_count,
        validate_pre_assessment_session,
    )

    module_title = "Opening with buyer relevance"
    flow = ensure_pre_assessment_practice(
        [
            "intro",
            "read",
            "read",
            "activity_so_what",
            "module_assessment",
            "module_assessment_report",
            "complete",
        ]
    )
    print("flow after ensure:", flow)
    print("has_trailing:", has_trailing_pre_assessment_practice(flow))
    print("trailing idx:", trailing_knowledge_check_quiz_index(flow))
    assert flow[flow.index("module_assessment") - 1] == "knowledge_check"

    n = pick_pre_assessment_item_count(module_title=module_title)
    prefs = pick_module_session_types(n, module_title=module_title)
    print(f"preferred count={n} types={prefs}")

    pack, from_ph = await generate_pre_assessment_session_for_module(
        api_key=api_key,
        taught_points=TAUGHT_POINTS,
        module_title=module_title,
        company_context=COMPANY,
    )
    ok, reason = validate_pre_assessment_session(pack)
    types = [it.get("type") for it in pack.get("items") or []]
    print(f"\nfrom_placeholder={from_ph} valid={ok} reason={reason!r}")
    print(f"item_count={len(pack.get('items') or [])} types={types}")
    for i, it in enumerate(pack.get("items") or [], 1):
        primary = it.get("primary") or {}
        print(
            f"  {i}. {it.get('type')} | taught={it.get('taughtPoint')!r}"
            f" | expl_len={len(str(primary.get('explanation') or ''))}"
        )

    out = ROOT / "scripts" / "output" / "stage5_pre_assessment_session.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(
            {
                "module_title": module_title,
                "flow_tail": flow[-5:],
                "from_placeholder": from_ph,
                "valid": ok,
                "reason": reason,
                "session": pack,
            },
            indent=2,
        )
    )
    print(f"\nWrote {out}")
    return 0 if ok and not from_ph else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
