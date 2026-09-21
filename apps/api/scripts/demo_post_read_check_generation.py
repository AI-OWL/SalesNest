#!/usr/bin/env python3
"""
Demo / Stage 3 review: generate postReadCheck packs for two realistic reads.

Usage (from apps/api):
  python3 scripts/demo_post_read_check_generation.py

Loads OPENAI_API_KEY from apps/api/.env (does not print the key).
Writes JSON samples to scripts/output/post_read_check_samples.json
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

# Load .env without printing secrets
env_path = ROOT / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


READ_ICP_PAIN = {
    "title": "ICP pains that create urgency",
    "sections": [
        {
            "heading": "Pain vs preference",
            "body": (
                "An ICP pain is a concrete operational problem your buyer feels today — "
                "not a nice-to-have wish. For HarborFlow, that looks like interview panels "
                "slipping into evenings, hiring managers losing candidates to slow scheduling, "
                "and recruiters firefighting calendar chaos instead of sourcing."
            ),
            "moments": [
                {
                    "kind": "point",
                    "text": (
                        "If they only say 'we want better tooling' without a felt cost "
                        "(lost candidates, overtime, missed SLAs), you are hearing preference, not pain."
                    ),
                }
            ],
        },
        {
            "heading": "How pain shows up on a call",
            "body": (
                "Listen for time, risk, and ownership: who gets paged when a panel slips, "
                "what happens to offer-accept rates when loops drag, and whether the buyer "
                "owns the scheduling bottleneck or just feels it."
            ),
        },
        {
            "heading": "Say this / Not this",
            "goodResponse": (
                "Sounds like evening panels are burning your hiring managers — "
                "who feels that pain first when a loop slips?"
            ),
            "badResponse": (
                "Our AI scheduling platform has Slack nudges and scorecards — want a demo?"
            ),
        },
    ],
    "spokenBeats": [
        "Pain is urgency you can hear — cost, risk, or time the buyer already owns.",
        "Preference sounds polite. Pain sounds expensive.",
    ],
}

READ_PITCH_OPEN = {
    "title": "Opening the pitch with buyer relevance",
    "sections": [
        {
            "heading": "Structure that earns the next 30 seconds",
            "body": (
                "A strong HarborFlow open has three beats: (1) a specific observation about "
                "their hiring motion, (2) the operational cost of slow panels, and "
                "(3) permission to explore whether scheduling friction is the bottleneck. "
                "Do not lead with features, logos, or a generic 'we help companies hire faster.'"
            ),
        },
        {
            "heading": "Relevance before proof",
            "body": (
                "Proof (customers, ROI) comes after they recognize the problem. "
                "If you dump case studies before relevance, buyers hear a pitch — "
                "not a diagnosis."
            ),
            "moments": [
                {
                    "kind": "point",
                    "text": (
                        "Example observation: 'I noticed your Austin eng roles jumped last quarter — "
                        "are evening panels still eating manager time?'"
                    ),
                }
            ],
        },
        {
            "heading": "Tone",
            "body": (
                "Direct but not pushy: name the friction, invite confirmation, then ask for a short next step. "
                "Too soft never earns urgency; too pushy forces a defensive 'send me an email.'"
            ),
        },
    ],
}


def _summarize_item(item: dict) -> dict:
    primary = item.get("primary") or {}
    alts = item.get("alternates") or []
    return {
        "type": item.get("type"),
        "taughtPoint": item.get("taughtPoint"),
        "primary": primary,
        "alternates": alts,
    }


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing — cannot run live generation demo.")
        return 1

    # Production-like: allow placeholder on failure for the script itself.
    os.environ["HATCH_POST_READ_CHECK_STRICT"] = "0"
    # Clear pytest marker if present
    os.environ.pop("PYTEST_CURRENT_TEST", None)

    from app.features.hatch_courses.post_read_check_generation import (
        generate_post_read_check_for_read,
        validate_post_read_check,
    )

    company_context = (
        "COMPANY: HarborFlow\n"
        "INDUSTRY: recruiting / interview scheduling software\n"
        "PRODUCT: AI-assisted interview scheduling for high-volume engineering hiring"
    )

    samples = []
    for title, payload, module in (
        (
            "ICP pains that create urgency",
            READ_ICP_PAIN,
            "Understanding Your ICP",
        ),
        (
            "Opening the pitch with buyer relevance",
            READ_PITCH_OPEN,
            "Your Pitch",
        ),
    ):
        print(f"\n=== Generating postReadCheck for: {title} ===")
        pack, from_ph = await generate_post_read_check_for_read(
            api_key=api_key,
            read_payload=payload,
            lesson_title=title,
            module_title=module,
            company_context=company_context,
            semaphore=None,
        )
        ok, reason = validate_post_read_check(pack)
        print(f"from_placeholder={from_ph} valid={ok} {reason}")
        samples.append(
            {
                "module": module,
                "lesson": title,
                "from_placeholder": from_ph,
                "valid": ok,
                "reason": reason,
                "items": [_summarize_item(it) for it in pack.get("items", [])],
            }
        )
        for i, it in enumerate(pack.get("items", []), 1):
            print(f"\n--- Item {i}: {it.get('type')} | {it.get('taughtPoint')} ---")
            print("PRIMARY:")
            print(json.dumps(it.get("primary"), indent=2)[:1200])
            print("ALTERNATES:")
            print(json.dumps(it.get("alternates"), indent=2)[:1200])

    out_dir = ROOT / "scripts" / "output"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "post_read_check_samples.json"
    out_path.write_text(json.dumps(samples, indent=2))
    print(f"\nWrote {out_path}")
    return 0 if all(s["valid"] and not s["from_placeholder"] for s in samples) else 2


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
