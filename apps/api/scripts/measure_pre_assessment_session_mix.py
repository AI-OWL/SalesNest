#!/usr/bin/env python3
"""
Measure Feature 2 pre-assessment placeholder rate + type/axis mix (15 modules).

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/measure_pre_assessment_session_mix.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Tuple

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

# 15 diverse modules — mix of definitional, sequence, objection, competitive.
MODULES: List[Tuple[str, List[str]]] = [
    (
        "Opening with buyer relevance",
        [
            "Strong open: specific observation, cost of slow panels, permission to explore.",
            "Do not lead with features or ROI before naming friction.",
            "Tone: name friction, invite confirmation, then ask for a next step.",
        ],
    ),
    (
        "ICP pains that create urgency",
        [
            "An ICP pain is a concrete operational problem with felt cost.",
            "Preference sounds like 'we want better tooling' without urgency.",
            "Evening panels, lost candidates, and missed SLAs are pain signals.",
        ],
    ),
    (
        "We're happy with Greenhouse",
        [
            "Acknowledge the ATS, then isolate scheduling friction.",
            "HarborFlow sits beside the ATS — it does not replace the system of record.",
            "Status-quo objections need friction isolation, not a teardown.",
        ],
    ),
    (
        "Who owns the scheduling bottleneck",
        [
            "Ask who gets paged when a panel slips.",
            "Recruiters feel chaos; hiring managers own offer-accept risk.",
            "Owner vs feeler: who can change the process.",
        ],
    ),
    (
        "BANT for high-volume eng hiring",
        [
            "Qualify need before budget theater.",
            "Confirm open eng reqs and urgency before pricing talk.",
            "Authority maps to hiring manager plus recruiter, not just one.",
        ],
    ),
    (
        "HarborFlow vs calendar-only tools",
        [
            "Panel orchestration beats one-to-one calendar booking.",
            "Multi-interviewer coordination is the differentiator.",
            "A booking link is not panel orchestration.",
        ],
    ),
    (
        "Next-step language that sticks",
        [
            "Calendar hold beats vague 'I'll send something over'.",
            "Name a specific time window and owner for the next step.",
            "Vague follow-ups stall multi-threaded deals.",
        ],
    ),
    (
        "How pain shows up on a call",
        [
            "Pain language includes overtime, missed SLAs, and lost candidates.",
            "Preference language sounds like 'nicer UI' without cost.",
            "Listen for time risk ownership when loops slip.",
        ],
    ),
    (
        "Getting the hiring manager in the room",
        [
            "Invite the manager to a 15-minute panel-friction debrief.",
            "Without the manager, urgency stays abstract.",
            "Do not default to a full product demo for the first multi-thread ask.",
        ],
    ),
    (
        "First-touch lines that earn a reply",
        [
            "Open with a specific observation about their hiring loop, not a pitch.",
            "Ask one sharp question that invites a short reply.",
            "Avoid feature lists and logo dumps in the first touch.",
        ],
    ),
    (
        "Proof points that land after relevance",
        [
            "Share proof only after the buyer confirms the friction is real.",
            "Time-to-schedule metrics beat generic ROI claims early.",
            "Customer stories should map to the same pain the buyer named.",
        ],
    ),
    (
        "Send me an email",
        [
            "Treat 'send me an email' as a stall unless you lock a next step.",
            "Offer a calendar hold and a one-page summary together.",
            "Do not disappear into a long deck attachment as the only follow-up.",
        ],
    ),
    (
        "Calendar hold vs loose follow-up",
        [
            "A calendar hold creates mutual commitment; a vague follow-up does not.",
            "Name who owns the hold and what decision it supports.",
            "Loose 'I'll ping you next week' language loses multi-threaded deals.",
        ],
    ),
    (
        "Relevance before case studies",
        [
            "Diagnose the buyer's panel friction before presenting case studies.",
            "Case studies without relevance feel like a pitch deck.",
            "Match the story industry and hiring volume to this buyer.",
        ],
    ),
    (
        "Booking link is not panel orchestration",
        [
            "A booking link schedules one interview; it does not coordinate a panel.",
            "Panel orchestration handles multi-interviewer constraints.",
            "Do not equate self-serve links with HarborFlow's coordination layer.",
        ],
    ),
]


def axis_of(t: str) -> str:
    from app.features.hatch_courses.post_read_check_generation import (
        _AXIS_CLASSIFY,
        _AXIS_RECALL,
        _AXIS_STRUCTURE,
    )

    if t in _AXIS_RECALL:
        return "RECALL"
    if t in _AXIS_STRUCTURE:
        return "STRUCTURE"
    if t in _AXIS_CLASSIFY:
        return "CLASSIFY"
    return "OTHER"


async def main() -> int:
    api = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api:
        print("OPENAI_API_KEY missing")
        return 1

    from app.features.hatch_courses.pre_assessment_session_generation import (
        generate_pre_assessment_session_for_module_detailed,
        pick_module_session_types,
        pick_pre_assessment_item_count,
        validate_pre_assessment_session,
    )
    from app.features.hatch_courses.post_read_check_generation import (
        pack_covers_three_axes,
    )

    sem = asyncio.Semaphore(3)
    type_counts: Counter = Counter()
    axis_counts: Counter = Counter()
    fail_reasons: Counter = Counter()
    rows: List[Dict[str, Any]] = []

    async def one(title: str, points: List[str]):
        async with sem:
            n = pick_pre_assessment_item_count(module_title=title)
            prefs = pick_module_session_types(n, module_title=title)
            pack, ph, fail_reason = await generate_pre_assessment_session_for_module_detailed(
                api_key=api,
                taught_points=points,
                module_title=title,
                company_context=COMPANY,
            )
        ok, reason = validate_pre_assessment_session(pack)
        types = [it.get("type") for it in (pack.get("items") or [])]
        axes = [axis_of(str(t)) for t in types]
        for t in types:
            type_counts[str(t)] += 1
        for a in axes:
            axis_counts[a] += 1
        if ph:
            fail_reasons[fail_reason or "unknown"] += 1
        print(
            f"  {title[:42]:42} n={len(types)} ph={ph} "
            f"R={axes.count('RECALL')} S={axes.count('STRUCTURE')} C={axes.count('CLASSIFY')}"
            + (f" fail={fail_reason!r}" if ph else "")
        )
        return {
            "module": title,
            "preferred_count": n,
            "preferred_types": prefs,
            "from_placeholder": ph,
            "fail_reason": fail_reason,
            "valid": ok,
            "reason": reason,
            "types": types,
            "axes": axes,
            "axis_counts": {
                "RECALL": axes.count("RECALL"),
                "STRUCTURE": axes.count("STRUCTURE"),
                "CLASSIFY": axes.count("CLASSIFY"),
            },
        }

    print(f"=== Feature 2 pre-assessment mix ({len(MODULES)} modules) ===")
    results = await asyncio.gather(
        *[one(t, p) for t, p in MODULES], return_exceptions=True
    )
    for r in results:
        if isinstance(r, Exception):
            print("ERROR", r)
            continue
        rows.append(r)

    total = sum(type_counts.values()) or 1
    type_mix = {
        t: {"count": c, "share": round(c / total, 4)}
        for t, c in sorted(type_counts.items(), key=lambda x: -x[1])
    }
    axis_total = sum(axis_counts.values()) or 1
    axis_mix = {
        a: {
            "count": axis_counts.get(a, 0),
            "share": round(axis_counts.get(a, 0) / axis_total, 4),
        }
        for a in ("RECALL", "STRUCTURE", "CLASSIFY", "OTHER")
    }

    n_mod = len(rows) or 1
    n_ph = sum(1 for r in rows if r.get("from_placeholder"))
    summary = {
        "modules": len(rows),
        "total_items": total,
        "placeholder_packs": n_ph,
        "placeholder_rate": round(n_ph / n_mod, 4),
        "valid_packs": sum(1 for r in rows if r.get("valid")),
        "three_axis_packs": sum(
            1
            for r in rows
            if pack_covers_three_axes(
                {"items": [{"type": t} for t in r.get("types") or []]}
            )
        ),
        "placeholder_fail_reasons": dict(fail_reasons),
        "type_counts": dict(type_counts),
        "type_mix": type_mix,
        "axis_counts": dict(axis_counts),
        "axis_mix": axis_mix,
        "packs": rows,
        "feature1_placeholder_benchmark": {"reads": 18, "placeholder": 2, "rate": 0.1111},
    }

    print("\n=== PLACEHOLDER ===")
    print(f"  rate={summary['placeholder_rate']*100:.1f}% ({n_ph}/{len(rows)})")
    print(f"  Feature 1 benchmark: 11.1% (2/18)")
    if fail_reasons:
        print("  fail reasons:")
        for reason, c in fail_reasons.most_common():
            print(f"    [{c}] {reason[:120]}")

    print("\n=== AGGREGATE AXIS MIX ===")
    for a in ("RECALL", "STRUCTURE", "CLASSIFY"):
        info = axis_mix[a]
        print(f"  {a}: {info['count']} ({info['share']*100:.1f}%)")

    print("\n=== AGGREGATE TYPE MIX ===")
    for t, info in type_mix.items():
        print(f"  {t}: {info['count']} ({info['share']*100:.1f}%)")

    path = ROOT / "scripts" / "output" / "pre_assessment_session_mix.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(summary, indent=2))
    print(f"\nWrote {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
