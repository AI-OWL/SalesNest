#!/usr/bin/env python3
"""
Regenerate rank_priority examples after pedagogical-order prompt fix.

Focus: pitch tone sequence (name friction → invite confirmation → next step)
plus a few other sequenced lessons. Confirms order matches lesson text.

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/verify_rank_priority_order.py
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
    "INDUSTRY: recruiting / interview scheduling\n"
    "PRODUCT: AI-assisted interview scheduling"
)

# (module, lesson, payload, expected_order_substrings top→bottom)
CASES: List[Tuple[str, str, Dict[str, Any], List[str]]] = [
    (
        "Your Pitch",
        "Opening the pitch with buyer relevance",
        {
            "title": "Opening the pitch with buyer relevance",
            "sections": [
                {
                    "heading": "Three-beat open",
                    "body": (
                        "A strong HarborFlow open: (1) specific observation, "
                        "(2) cost of slow panels, (3) permission to explore."
                    ),
                },
                {
                    "heading": "Tone",
                    "body": (
                        "Direct but not pushy: name the friction, invite confirmation, "
                        "then ask for a short next step. Too soft never earns urgency; "
                        "too pushy forces a defensive 'send me an email.'"
                    ),
                },
            ],
        },
        ["name", "confirm", "next"],
    ),
    (
        "Your Pitch",
        "Three-beat open structure",
        {
            "title": "Three-beat open structure",
            "sections": [
                {
                    "heading": "The sequence",
                    "body": (
                        "Always deliver the open in this order: first a specific observation "
                        "about their hiring motion, second the operational cost of slow panels, "
                        "third permission to explore whether scheduling is the bottleneck. "
                        "Never reverse this order."
                    ),
                },
            ],
        },
        ["observation", "cost", "permission"],
    ),
    (
        "Closing",
        "Next-step language that sticks",
        {
            "title": "Next-step language that sticks",
            "sections": [
                {
                    "heading": "Progression",
                    "body": (
                        "Move the conversation in this order: name a concrete next step, "
                        "propose a calendar hold, then confirm the owner who will show up. "
                        "Do not end on a vague 'I'll send something over.'"
                    ),
                },
            ],
        },
        ["next step", "calendar", "owner"],
    ),
    (
        "Discovery",
        "Who owns the scheduling bottleneck",
        {
            "title": "Who owns the scheduling bottleneck",
            "sections": [
                {
                    "heading": "Discovery order",
                    "body": (
                        "Ask in this order: first who gets paged when a panel slips, "
                        "second whether they own the fix, third what tools they use today. "
                        "Ownership questions come after the page/ownership signal, not before "
                        "the felt pain."
                    ),
                },
            ],
        },
        ["paged", "own", "tool"],
    ),
]


def _norm(s: str) -> str:
    return " ".join((s or "").lower().split())


def order_matches(texts: List[str], expected_subs: List[str]) -> bool:
    """Each expected substring must appear in order across consecutive items."""
    if len(texts) < len(expected_subs):
        return False
    # Find increasing indices where each substring appears
    start = 0
    for sub in expected_subs:
        found = None
        for i in range(start, len(texts)):
            if sub in _norm(texts[i]):
                found = i
                break
        if found is None:
            return False
        start = found + 1
    return True


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing")
        return 1

    from app.features.hatch_courses.post_read_check_generation import (
        generate_post_read_check_for_read,
        is_salvage_explanation,
        pack_has_salvage_explanation,
    )

    results = []
    for module, lesson, payload, expected in CASES:
        print(f"\n=== {lesson} ===")
        # Generate a few times if rank not present
        best = None
        for attempt in range(3):
            pack, ph = await generate_post_read_check_for_read(
                api_key=api_key,
                read_payload=payload,
                lesson_title=lesson,
                module_title=module,
                company_context=COMPANY,
            )
            ranks = [
                it for it in pack.get("items") or [] if it.get("type") == "checkpoint_rank_priority"
            ]
            if ranks:
                best = (pack, ph, ranks)
                break
            best = (pack, ph, ranks)
            print(
                f"  attempt {attempt+1}: no rank_priority (types={[it.get('type') for it in pack.get('items') or []]})"
            )

        pack, ph, ranks = best
        row = {
            "lesson": lesson,
            "from_placeholder": ph,
            "has_salvage": pack_has_salvage_explanation(pack),
            "types": [it.get("type") for it in pack.get("items") or []],
            "ranks": [],
        }
        for it in ranks:
            primary = it.get("primary") or {}
            texts = [x.get("text") for x in (primary.get("items") or []) if isinstance(x, dict)]
            ok = order_matches([str(t) for t in texts], expected)
            expl = primary.get("explanation") or ""
            entry = {
                "taughtPoint": it.get("taughtPoint"),
                "order": texts,
                "expected_subs": expected,
                "order_ok": ok,
                "explanation": expl,
                "expl_salvaged": is_salvage_explanation(expl),
            }
            row["ranks"].append(entry)
            print(f"  taught={it.get('taughtPoint')}")
            for i, t in enumerate(texts, 1):
                print(f"    {i}. {t}")
            print(f"  order_ok={ok} expl_salvaged={is_salvage_explanation(expl)}")
            print(f"  expl: {expl[:200]}")
        if not ranks:
            print("  WARNING: no rank_priority generated after retries")
            row["order_ok"] = None
        else:
            row["order_ok"] = all(r["order_ok"] for r in row["ranks"])
        results.append(row)

    out = ROOT / "scripts" / "output" / "rank_priority_verify.json"
    out.write_text(json.dumps(results, indent=2))
    ok_n = sum(1 for r in results if r.get("order_ok") is True)
    fail_n = sum(1 for r in results if r.get("order_ok") is False)
    missing = sum(1 for r in results if r.get("order_ok") is None)
    print(f"\n=== SUMMARY order_ok={ok_n} order_fail={fail_n} no_rank={missing} ===")
    print(f"Wrote {out}")
    return 0 if fail_n == 0 and missing == 0 else 2


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
