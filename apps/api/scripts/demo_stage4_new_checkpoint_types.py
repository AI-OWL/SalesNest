#!/usr/bin/env python3
"""
Stage 4: generate postReadCheck packs that exercise the 3 new checkpoint types.

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/demo_stage4_new_checkpoint_types.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List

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

TARGET_TYPES = {
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
}

READS = [
    (
        "Your Pitch",
        "Opening with buyer relevance",
        {
            "title": "Opening with buyer relevance",
            "sections": [
                {
                    "heading": "Three-beat open",
                    "body": (
                        "A strong HarborFlow open: (1) specific observation about hiring motion, "
                        "(2) operational cost of slow panels, (3) permission to explore scheduling "
                        "friction. Do not lead with features, logos, or ROI."
                    ),
                },
                {
                    "heading": "Relevance before proof",
                    "body": (
                        "Proof comes after they recognize the problem. Premature case studies "
                        "sound like a pitch, not a diagnosis."
                    ),
                },
                {
                    "heading": "Tone",
                    "body": (
                        "Name the friction, invite confirmation, then ask for a short next step."
                    ),
                },
            ],
        },
    ),
    (
        "Objection Handling",
        "Happy with our ATS",
        {
            "title": "Happy with our ATS",
            "sections": [
                {
                    "heading": "Status quo",
                    "body": (
                        "Happy-with-ATS is often status quo. Acknowledge the ATS, then isolate "
                        "scheduling: panels still slip even when the ATS is fine. HarborFlow "
                        "sits beside the ATS — it does not replace the system of record."
                    ),
                },
            ],
        },
    ),
    (
        "Understanding Your ICP",
        "Pain vs preference",
        {
            "title": "Pain vs preference",
            "sections": [
                {
                    "heading": "Felt cost",
                    "body": (
                        "Pain is a concrete operational problem with felt cost — evening panels, "
                        "lost candidates, missed SLAs. Preference sounds like 'we want better "
                        "tooling' without urgency."
                    ),
                },
            ],
        },
    ),
]


async def generate_until_targets(
    *,
    api_key: str,
    module: str,
    lesson: str,
    payload: Dict[str, Any],
    max_attempts: int = 4,
) -> Dict[str, Any]:
    from app.features.hatch_courses.post_read_check_generation import (
        generate_post_read_check_for_read,
        is_salvage_explanation,
        pack_has_salvage_explanation,
        validate_post_read_check,
    )

    best = None
    found: Dict[str, Dict[str, Any]] = {}
    for attempt in range(1, max_attempts + 1):
        pack, ph = await generate_post_read_check_for_read(
            api_key=api_key,
            read_payload=payload,
            lesson_title=lesson,
            module_title=module,
            company_context=COMPANY,
        )
        ok, reason = validate_post_read_check(pack)
        types = [it.get("type") for it in pack.get("items") or []]
        print(f"  attempt {attempt}: ph={ph} valid={ok} types={types}")
        if not ok:
            print(f"    invalid: {reason}")
            continue
        best = {
            "module": module,
            "lesson": lesson,
            "from_placeholder": ph,
            "has_salvage": pack_has_salvage_explanation(pack),
            "types": types,
            "items": pack.get("items") or [],
        }
        for it in pack.get("items") or []:
            t = it.get("type")
            if t in TARGET_TYPES and t not in found:
                primary = it.get("primary") or {}
                found[t] = {
                    "module": module,
                    "lesson": lesson,
                    "taughtPoint": it.get("taughtPoint"),
                    "primary": primary,
                    "alternate0": (it.get("alternates") or [None])[0],
                    "expl_salvaged": is_salvage_explanation(primary.get("explanation")),
                }
        if len(found) == len(TARGET_TYPES):
            break
        # Prefer regenerating until we collect all three types across runs
        if found and attempt >= 2 and len(found) >= 2:
            break
    return {"pack": best, "found": found}


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing")
        return 1

    collected: Dict[str, Dict[str, Any]] = {}
    packs: List[Dict[str, Any]] = []
    for module, lesson, payload in READS:
        print(f"\n=== {module} / {lesson} ===")
        result = await generate_until_targets(
            api_key=api_key, module=module, lesson=lesson, payload=payload
        )
        if result["pack"]:
            packs.append(result["pack"])
        for t, sample in result["found"].items():
            if t not in collected:
                collected[t] = sample

    out = {
        "collected_types": sorted(collected.keys()),
        "missing_types": sorted(TARGET_TYPES - set(collected.keys())),
        "placeholder_packs": sum(1 for p in packs if p.get("from_placeholder")),
        "salvage_packs": sum(1 for p in packs if p.get("has_salvage")),
        "pack_count": len(packs),
        "examples": collected,
        "packs": packs,
    }
    path = ROOT / "scripts" / "output" / "stage4_new_checkpoint_samples.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=2))

    print("\n=== SUMMARY ===")
    print(f"collected: {out['collected_types']}")
    print(f"missing: {out['missing_types']}")
    print(f"placeholder_packs: {out['placeholder_packs']}/{out['pack_count']}")
    print(f"salvage_packs: {out['salvage_packs']}/{out['pack_count']}")
    for t, ex in collected.items():
        print(f"\n--- {t} | {ex['lesson']} ---")
        print(f"taught: {ex.get('taughtPoint')}")
        print(json.dumps(ex.get("primary"), indent=2)[:900])
        print(f"expl_salvaged={ex.get('expl_salvaged')}")
    print(f"\nWrote {path}")
    return 0 if not out["missing_types"] else 2


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
