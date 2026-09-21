#!/usr/bin/env python3
"""
Measure postReadCheck quality across a larger HarborFlow sample.

Reports:
  - explanation salvage-fallback rate (variants missing a real explanation
    before salvage / total variants)
  - rank_priority items generated + a manual-friendly dump for order review

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/measure_post_read_check_quality.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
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
    "INDUSTRY: recruiting / interview scheduling software\n"
    "PRODUCT: AI-assisted interview scheduling for high-volume engineering hiring"
)

# 10 distinct HarborFlow-style reads (covers ICP, pitch, discovery, objection, etc.)
READS: List[Tuple[str, str, Dict[str, Any]]] = [
    (
        "Understanding Your ICP",
        "ICP pains that create urgency",
        {
            "title": "ICP pains that create urgency",
            "sections": [
                {
                    "heading": "Pain vs preference",
                    "body": (
                        "An ICP pain is a concrete operational problem your buyer feels today — "
                        "not a nice-to-have wish. HarborFlow pains: evening panels, lost candidates, "
                        "recruiters firefighting calendar chaos."
                    ),
                },
                {
                    "heading": "How pain shows up",
                    "body": "Listen for time, risk, and ownership on the call.",
                },
            ],
            "spokenBeats": ["Preference sounds polite. Pain sounds expensive."],
        },
    ),
    (
        "Your Pitch",
        "Opening the pitch with buyer relevance",
        {
            "title": "Opening the pitch with buyer relevance",
            "sections": [
                {
                    "heading": "Three-beat open",
                    "body": (
                        "A strong HarborFlow open: (1) specific observation about hiring motion, "
                        "(2) operational cost of slow panels, (3) permission to explore scheduling friction. "
                        "Do not lead with features or logos."
                    ),
                },
                {
                    "heading": "Tone",
                    "body": (
                        "Direct but not pushy: name the friction, invite confirmation, "
                        "then ask for a short next step."
                    ),
                },
            ],
        },
    ),
    (
        "Discovery",
        "Who owns the scheduling bottleneck",
        {
            "title": "Who owns the scheduling bottleneck",
            "sections": [
                {
                    "heading": "Owner vs feeler",
                    "body": (
                        "The economic buyer may feel evening-panel pain without owning the calendar. "
                        "Ask who gets paged when a loop slips and who can change the process."
                    ),
                },
                {
                    "heading": "Say this",
                    "goodResponse": "Who owns fixing panel slips when managers push interviews later?",
                    "badResponse": "Sounds like you all hate calendars — want AI?",
                },
            ],
        },
    ),
    (
        "Objection Handling",
        "We're happy with Greenhouse",
        {
            "title": "We're happy with Greenhouse",
            "sections": [
                {
                    "heading": "Status-quo objection",
                    "body": (
                        "Happy-with-ATS is often status quo, not a feature gap. Acknowledge the ATS, "
                        "then isolate scheduling specifically: panels still slip even when the ATS is fine."
                    ),
                },
                {
                    "heading": "Bridge",
                    "body": "HarborFlow sits beside the ATS — it does not replace the system of record.",
                },
            ],
        },
    ),
    (
        "Multi-threading",
        "Getting the hiring manager in the room",
        {
            "title": "Getting the hiring manager in the room",
            "sections": [
                {
                    "heading": "Why recruiters alone stall",
                    "body": (
                        "Recruiters feel calendar chaos; hiring managers own offer-accept risk. "
                        "Without the manager, urgency stays abstract."
                    ),
                },
                {
                    "heading": "Ask",
                    "body": "Invite the manager to a 15-minute panel-friction debrief, not a full product demo.",
                },
            ],
        },
    ),
    (
        "Qualification",
        "BANT for high-volume eng hiring",
        {
            "title": "BANT for high-volume eng hiring",
            "sections": [
                {
                    "heading": "Need first",
                    "body": (
                        "Qualify need before budget theater: open eng reqs, time-to-schedule, "
                        "offer-accept drop when loops drag past two weeks."
                    ),
                },
                {
                    "heading": "Authority",
                    "body": "Map recruiter + HM + RevOps/IT for calendar integrations early.",
                },
            ],
        },
    ),
    (
        "Competitive",
        "HarborFlow vs calendar-only tools",
        {
            "title": "HarborFlow vs calendar-only tools",
            "sections": [
                {
                    "heading": "Where calendars stop",
                    "body": (
                        "Calendly-style tools book one-to-one. High-volume eng panels need "
                        "multi-interviewer coordination, slack nudges, and scorecard readiness."
                    ),
                },
                {
                    "heading": "Positioning",
                    "body": "Sell the panel orchestration layer, not another booking link.",
                },
            ],
        },
    ),
    (
        "Closing",
        "Next-step language that sticks",
        {
            "title": "Next-step language that sticks",
            "sections": [
                {
                    "heading": "Concrete over vague",
                    "body": (
                        "Replace 'I'll send something over' with a named next step: "
                        "15-min manager debrief Thursday, or forward three recent slipped panels."
                    ),
                },
                {
                    "heading": "Soft vs stuck",
                    "body": "Too soft loses the thread; too hard triggers 'email me'. Aim for a calendar hold.",
                },
            ],
        },
    ),
    (
        "Email / LinkedIn",
        "First-touch lines that earn a reply",
        {
            "title": "First-touch lines that earn a reply",
            "sections": [
                {
                    "heading": "Observation over pitch",
                    "body": (
                        "Lead with a hiring-motion observation (Austin eng spike, evening panels), "
                        "not product bullets. Ask one diagnostic question."
                    ),
                },
                {
                    "heading": "Don't",
                    "body": "Avoid 'We automate interview scheduling with AI — book a demo' as the first line.",
                },
            ],
        },
    ),
    (
        "Metrics",
        "Proof points that land after relevance",
        {
            "title": "Proof points that land after relevance",
            "sections": [
                {
                    "heading": "Order of proof",
                    "body": (
                        "Share ROI and customer stories only after the buyer recognizes panel friction. "
                        "Premature proof sounds like a pitch deck."
                    ),
                },
                {
                    "heading": "Useful metrics",
                    "body": "Time-to-schedule, evening-panel rate, offer-accept when loops compress.",
                },
            ],
        },
    ),
]


def _as_record(v: Any) -> Dict[str, Any]:
    return v if isinstance(v, dict) else {}


def _str(v: Any) -> str:
    return v.strip() if isinstance(v, str) else ""


def _as_list(v: Any) -> List[Any]:
    return v if isinstance(v, list) else []


def count_pre_salvage_gaps(raw: Any) -> Tuple[int, int, List[str]]:
    """
    Count variants missing a real explanation in raw LLM output
    (before any salvage fill). Returns (missing, total, detail_tags).
    """
    from app.features.hatch_courses.post_read_check_generation import (
        _ITEM_META_KEYS,
        _coerce_item_primary,
        is_salvage_explanation,
    )

    data = raw
    if isinstance(raw, dict) and isinstance(raw.get("postReadCheck"), dict):
        data = raw["postReadCheck"]
    if not isinstance(data, dict):
        return 0, 0, ["raw_not_object"]

    missing = 0
    total = 0
    details: List[str] = []
    for i, item in enumerate(_as_list(data.get("items"))):
        row = _as_record(item)
        itype = _str(row.get("type")) or f"item{i}"
        primary = _coerce_item_primary(row)
        variants = [primary] + _as_list(row.get("alternates"))
        for j, var in enumerate(variants):
            v = _as_record(var)
            if not v and j == 0:
                # empty primary after coerce still counts if item had flat keys only
                continue
            total += 1
            expl = _str(v.get("explanation"))
            reveal = _str(v.get("reveal"))
            has_real = bool(expl) or bool(reveal)
            if not has_real or is_salvage_explanation(expl) or is_salvage_explanation(reveal):
                missing += 1
                tag = "primary" if j == 0 else f"alt{j-1}"
                details.append(f"{itype}/{tag}")
    return missing, total, details


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing")
        return 1

    from app.features.hatch_courses.ai_content_generator import _call_llm
    from app.features.hatch_courses.post_read_check_generation import (
        generate_post_read_check_for_read,
        is_salvage_explanation,
        normalize_post_read_check,
        validate_post_read_check,
    )
    from app.prompts.loader import render_prompt

    sem = asyncio.Semaphore(4)
    rows = []
    salvage_missing = 0
    salvage_total = 0
    pack_salvage_variants = 0
    pack_total_variants = 0
    rank_items: List[Dict[str, Any]] = []

    async def one(module: str, lesson: str, payload: Dict[str, Any]):
        nonlocal salvage_missing, salvage_total, pack_salvage_variants, pack_total_variants
        lesson_text = __import__(
            "app.features.hatch_courses.post_read_check_generation",
            fromlist=["extract_read_lesson_text"],
        ).extract_read_lesson_text(payload)
        user_prompt = render_prompt(
            "hatch/generation/post_read_check.j2",
            {
                "lesson_title": lesson,
                "module_title": module,
                "lesson_text": lesson_text,
                "company_context": COMPANY,
            },
        ).strip()
        messages = [
            {
                "role": "system",
                "content": (
                    "You write short sales-training comprehension checks as Hatch Coach. "
                    "Return ONLY valid JSON matching the requested schema."
                ),
            },
            {"role": "user", "content": user_prompt},
        ]
        async with sem:
            raw = await _call_llm(
                api_key, messages, model="gpt-4o-mini", temperature=0.4, semaphore=None
            )
        miss, tot, details = count_pre_salvage_gaps(raw)
        salvage_missing += miss
        salvage_total += tot

        pack, from_ph = await generate_post_read_check_for_read(
            api_key=api_key,
            read_payload=payload,
            lesson_title=lesson,
            module_title=module,
            company_context=COMPANY,
            semaphore=sem,
        )
        # Count salvage markers in final pack
        for it in pack.get("items") or []:
            for label, var in [("primary", it.get("primary"))] + [
                (f"alt{j}", a) for j, a in enumerate(it.get("alternates") or [])
            ]:
                v = _as_record(var)
                pack_total_variants += 1
                if is_salvage_explanation(_str(v.get("explanation"))) or is_salvage_explanation(
                    _str(v.get("reveal"))
                ):
                    pack_salvage_variants += 1
                if it.get("type") == "checkpoint_rank_priority" and label == "primary":
                    rank_items.append(
                        {
                            "module": module,
                            "lesson": lesson,
                            "taughtPoint": it.get("taughtPoint"),
                            "prompt": v.get("prompt"),
                            "order": [
                                _as_record(x).get("text") for x in (_as_list(v.get("items")))
                            ],
                            "explanation": v.get("explanation"),
                            "salvaged": is_salvage_explanation(_str(v.get("explanation"))),
                        }
                    )

        return {
            "module": module,
            "lesson": lesson,
            "from_placeholder": from_ph,
            "valid": validate_post_read_check(pack)[0],
            "raw_missing_explanations": miss,
            "raw_total_variants": tot,
            "raw_gap_details": details,
            "types": [it.get("type") for it in pack.get("items") or []],
        }

    results = await asyncio.gather(
        *[one(m, l, p) for m, l, p in READS], return_exceptions=True
    )
    for r in results:
        if isinstance(r, Exception):
            print("ERROR", r)
            continue
        rows.append(r)
        print(
            f"- {r['module']} / {r['lesson']}: "
            f"ph={r['from_placeholder']} gaps={r['raw_missing_explanations']}/{r['raw_total_variants']} "
            f"types={r['types']}"
        )
        if r["raw_gap_details"]:
            print(f"    missing: {', '.join(r['raw_gap_details'])}")

    rate = (salvage_missing / salvage_total) if salvage_total else 0.0
    pack_rate = (pack_salvage_variants / pack_total_variants) if pack_total_variants else 0.0
    summary = {
        "reads": len(rows),
        "raw_variants_missing_explanation": salvage_missing,
        "raw_variants_total": salvage_total,
        "raw_salvage_would_trigger_rate": round(rate, 4),
        "final_pack_salvage_marker_variants": pack_salvage_variants,
        "final_pack_total_variants": pack_total_variants,
        "final_pack_salvage_rate": round(pack_rate, 4),
        "placeholder_packs": sum(1 for r in rows if r.get("from_placeholder")),
        "rank_priority_count": len(rank_items),
        "rank_items": rank_items,
        "rows": rows,
    }
    out = ROOT / "scripts" / "output" / "post_read_check_quality_measure.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, indent=2))
    print("\n=== SUMMARY ===")
    print(json.dumps({k: summary[k] for k in summary if k not in ("rows", "rank_items")}, indent=2))
    print(f"\nWrote {out}")
    if rank_items:
        print("\n=== RANK_PRIORITY ITEMS ===")
        for ri in rank_items:
            print(f"\n{ri['lesson']} | {ri['taughtPoint']}")
            print(f"  prompt: {ri['prompt']}")
            for i, t in enumerate(ri["order"], 1):
                print(f"  {i}. {t}")
            print(f"  expl salvaged={ri['salvaged']}: {(ri['explanation'] or '')[:160]}")
    return 0


if __name__ == "__main__":
    # is_salvage_explanation must exist — define a stub import path if missing early
    raise SystemExit(asyncio.run(main()))
