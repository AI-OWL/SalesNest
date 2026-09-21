#!/usr/bin/env python3
"""
Pre-Stage-5 checks for checkpoint_type_answer:

1) False-negative rate: generate type-answer items, invent plausible correct
   paraphrases, grade with the same normalize/fuzzy rules as the FE.
2) Natural type mix: generate postReadCheck for 18 reads with NO type forcing.

Usage (from apps/api):
  PYTHONPATH=../ai-orchestrator:../training-hub:. ./venv/bin/python \\
    scripts/measure_type_answer_quality.py
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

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


# ---------------------------------------------------------------------------
# Mirror FE normalizeCheckpointAnswer / gradeTypeAnswer (keep in sync)
# ---------------------------------------------------------------------------

_STOP = {
    "a",
    "an",
    "the",
    "of",
    "to",
    "in",
    "on",
    "for",
    "and",
    "or",
    "is",
    "are",
    "be",
    "with",
    "that",
    "this",
    "it",
    "related",
    "associated",
    "about",
    "ability",
    "system",
    "support",
}

_SYNONYM_GROUPS = [
    ["problem", "issue", "challenge", "hurdle", "pain", "friction", "bottleneck"],
    ["operational", "operations", "operating", "oper"],
    ["urgency", "urgent", "pressure"],
    ["cost", "expense", "expenses", "price"],
    ["felt", "perceived", "real"],
    ["invite", "bring", "include", "engage", "get", "involve"],
    ["manager", "managers", "hm"],
    ["qualify", "identify", "clarify", "evaluate", "assess"],
    ["need", "necessity", "requirement", "requirements"],
    ["orchestration", "orchestrat", "coordination", "coordinat", "management"],
    ["panel", "panels"],
    ["scheduling", "schedule", "schedul"],
    ["observation", "insight", "detail"],
    ["permission", "consent", "authorization", "agreement"],
    ["specific", "particular", "concrete", "tangible", "clear"],
    ["hiring", "recruitment", "recruit", "staffing"],
]


def normalize_checkpoint_answer(raw: str) -> str:
    text = str(raw or "").lower()
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _light_stem(token: str) -> str:
    t = token
    if len(t) > 7 and t.endswith("ational"):
        t = t[:-7]  # operational → oper
    elif len(t) > 6 and t.endswith("ation"):
        t = t[:-5]  # operation → oper
    elif len(t) > 5 and t.endswith("ing"):
        t = t[:-3]
    elif len(t) > 4 and t.endswith("ed"):
        t = t[:-2]
    elif len(t) > 4 and t.endswith("ion"):
        t = t[:-3]
    elif len(t) > 3 and t.endswith("es"):
        t = t[:-2]
    elif len(t) > 3 and t.endswith("s") and not t.endswith("ss"):
        t = t[:-1]
    if len(t) > 5 and t.endswith("al"):
        t = t[:-2]
    return t


_SYNONYM_OF: Dict[str, set] = {}
for _group in _SYNONYM_GROUPS:
    _stemmed = {_light_stem(g) for g in _group}
    for _s in _stemmed:
        _SYNONYM_OF[_s] = _stemmed


def _token_set(normalized: str) -> set:
    out = set()
    for raw in normalized.split():
        if not raw or raw in _STOP:
            continue
        out.add(_light_stem(raw))
    return out


def _tokens_compatible(a: str, b: str) -> bool:
    if a == b:
        return True
    if len(a) >= 4 and len(b) >= 4 and (a.startswith(b) or b.startswith(a)):
        return True
    syn = _SYNONYM_OF.get(a)
    if syn and b in syn:
        return True
    return False


def _token_overlap_ratio(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    hit = 0
    for ta in a:
        for tb in b:
            if _tokens_compatible(ta, tb):
                hit += 1
                break
    return hit / max(min(len(a), len(b)), 1)


def _keyword_phrase_present(normalized_answer: str, answer_tokens: set, keyword: str) -> bool:
    phrase = normalize_checkpoint_answer(keyword)
    if not phrase:
        return False
    if phrase in normalized_answer:
        return True
    parts = list(_token_set(phrase))
    if not parts:
        return False
    for p in parts:
        if p in answer_tokens:
            continue
        if any(_tokens_compatible(t, p) for t in answer_tokens):
            continue
        return False
    return True


def grade_type_answer(
    answer: str,
    accepted_answers: List[str],
    keywords: Optional[List[str]] = None,
) -> bool:
    """Match FE gradeTypeAnswer: exact / containment / overlap≥0.33 / keywords."""
    normalized = normalize_checkpoint_answer(answer)
    if not normalized:
        return False
    accepted = [normalize_checkpoint_answer(a) for a in (accepted_answers or []) if a]
    accepted = [a for a in accepted if a]
    if any(a == normalized for a in accepted):
        return True
    if any(
        (len(a) >= 3 and a in normalized) or (len(normalized) >= 3 and normalized in a)
        for a in accepted
    ):
        return True
    answer_tokens = _token_set(normalized)
    best_overlap = 0.0
    best_hits = 0
    for a in accepted:
        acc_tokens = _token_set(a)
        overlap = _token_overlap_ratio(answer_tokens, acc_tokens)
        hits = 0
        for ta in answer_tokens:
            for tb in acc_tokens:
                if _tokens_compatible(ta, tb):
                    hits += 1
                    break
        best_overlap = max(best_overlap, overlap)
        best_hits = max(best_hits, hits)
        if overlap >= 0.33:
            return True
        if hits >= 2 and min(len(answer_tokens), len(acc_tokens)) <= 5:
            return True
    keys = [str(k or "").strip() for k in (keywords or []) if k]
    keys = [k for k in keys if k]
    if keys:
        hits = [k for k in keys if _keyword_phrase_present(normalized, answer_tokens, k)]
        if len(hits) == len(keys):
            return True
        need = max(1, (len(keys) + 1) // 2)
        if len(hits) >= need and (best_overlap >= 0.25 or best_hits >= 1):
            return True
    return False


# Legacy strict grader kept for comparison in reports
def grade_type_answer_v1_strict(
    answer: str,
    accepted_answers: List[str],
    keywords: Optional[List[str]] = None,
) -> bool:
    normalized = normalize_checkpoint_answer(answer)
    if not normalized:
        return False
    accepted = [normalize_checkpoint_answer(a) for a in (accepted_answers or []) if a]
    accepted = [a for a in accepted if a]
    if any(a == normalized for a in accepted):
        return True
    if any(
        (len(a) >= 3 and a in normalized) or (len(normalized) >= 3 and normalized in a)
        for a in accepted
    ):
        return True
    keys = [normalize_checkpoint_answer(k) for k in (keywords or []) if k]
    keys = [k for k in keys if k]
    if keys and all(k in normalized for k in keys):
        return True
    return False


READS_FOR_MIX: List[Tuple[str, str, Dict[str, Any]]] = [
    (
        "Understanding Your ICP",
        "ICP pains that create urgency",
        {
            "title": "ICP pains that create urgency",
            "sections": [
                {
                    "heading": "Pain vs preference",
                    "body": (
                        "An ICP pain is a concrete operational problem with felt cost — "
                        "evening panels, lost candidates, missed SLAs. Preference sounds like "
                        "'we want better tooling' without urgency."
                    ),
                }
            ],
        },
    ),
    (
        "Your Pitch",
        "Opening with buyer relevance",
        {
            "title": "Opening with buyer relevance",
            "sections": [
                {
                    "heading": "Three-beat open",
                    "body": (
                        "Strong HarborFlow open: (1) specific observation, (2) cost of slow "
                        "panels, (3) permission to explore. Do not lead with features or ROI. "
                        "Tone: name the friction, invite confirmation, then ask for a next step."
                    ),
                }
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
                        "Ask who gets paged when a panel slips, then whether they own the fix, "
                        "then what tools they use. Recruiters feel chaos; hiring managers own "
                        "offer-accept risk."
                    ),
                }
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
                    "heading": "Status quo",
                    "body": (
                        "Acknowledge the ATS, then isolate scheduling friction. HarborFlow sits "
                        "beside the ATS — it does not replace the system of record."
                    ),
                }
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
                        "Invite the manager to a 15-minute panel-friction debrief, not a full "
                        "product demo. Without the manager, urgency stays abstract."
                    ),
                }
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
                }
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
                        "multi-interviewer coordination, slack nudges, and scorecard readiness. "
                        "Sell the panel orchestration layer, not another booking link."
                    ),
                }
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
                        "Replace 'I'll send something over' with a named next step: 15-min "
                        "manager debrief Thursday, or forward three recent slipped panels. "
                        "Aim for a calendar hold."
                    ),
                }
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
                        "Lead with a hiring-motion observation, ask one diagnostic question. "
                        "Avoid 'We automate interview scheduling with AI — book a demo' as "
                        "the first line."
                    ),
                }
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
                        "Share ROI and customer stories only after the buyer recognizes panel "
                        "friction. Useful metrics: time-to-schedule, evening-panel rate, "
                        "offer-accept when loops compress."
                    ),
                }
            ],
        },
    ),
    (
        "Discovery",
        "Listening for time risk ownership",
        {
            "title": "Listening for time risk ownership",
            "sections": [
                {
                    "heading": "Three signals",
                    "body": (
                        "On discovery calls listen for time (how long loops take), risk "
                        "(what slips if panels drag), and ownership (who can change the process)."
                    ),
                }
            ],
        },
    ),
    (
        "Your Pitch",
        "Relevance before case studies",
        {
            "title": "Relevance before case studies",
            "sections": [
                {
                    "heading": "Diagnosis first",
                    "body": (
                        "If you dump case studies before relevance, buyers hear a pitch not a "
                        "diagnosis. Earn recognition of the problem first."
                    ),
                }
            ],
        },
    ),
    (
        "Objection Handling",
        "Send me an email",
        {
            "title": "Send me an email",
            "sections": [
                {
                    "heading": "Defensive exit",
                    "body": (
                        "Too-pushy opens force 'send me an email.' Soften by naming friction and "
                        "asking for a short next step instead of locking a demo."
                    ),
                }
            ],
        },
    ),
    (
        "Understanding Your ICP",
        "How pain shows up on a call",
        {
            "title": "How pain shows up on a call",
            "sections": [
                {
                    "heading": "Words that sound expensive",
                    "body": (
                        "Pain language: overtime, missed offers, evening panels burning managers. "
                        "Preference language: nicer UI, more features, someday tooling."
                    ),
                }
            ],
        },
    ),
    (
        "Closing",
        "Calendar hold vs loose follow-up",
        {
            "title": "Calendar hold vs loose follow-up",
            "sections": [
                {
                    "heading": "Commit the next step",
                    "body": (
                        "A calendar hold beats a vague 'I'll circle back.' Name the owner and "
                        "the time box in the same breath."
                    ),
                }
            ],
        },
    ),
    (
        "Multi-threading",
        "Recruiter plus hiring manager map",
        {
            "title": "Recruiter plus hiring manager map",
            "sections": [
                {
                    "heading": "Two seats",
                    "body": (
                        "Map both seats early: recruiter for process pain, hiring manager for "
                        "offer-accept risk. One-threaded deals stall."
                    ),
                }
            ],
        },
    ),
    (
        "Competitive",
        "Booking link is not panel orchestration",
        {
            "title": "Booking link is not panel orchestration",
            "sections": [
                {
                    "heading": "Positioning line",
                    "body": (
                        "A booking link schedules one meeting. Panel orchestration coordinates "
                        "many interviewers, nudges, and readiness before the loop."
                    ),
                }
            ],
        },
    ),
    (
        "Qualification",
        "Open reqs before budget theater",
        {
            "title": "Open reqs before budget theater",
            "sections": [
                {
                    "heading": "Need evidence",
                    "body": (
                        "Start with open eng reqs and loop latency. Budget questions come after "
                        "the need is concrete — otherwise you get theater."
                    ),
                }
            ],
        },
    ),
]


TYPE_ANSWER_SEED_READS = READS_FOR_MIX[:8]


async def _llm_json(api_key: str, messages: List[Dict[str, str]], *, temperature: float = 0.4):
    from app.features.hatch_courses.ai_content_generator import _call_llm

    return await _call_llm(
        api_key, messages, model="gpt-4o-mini", temperature=temperature, semaphore=None
    )


async def collect_type_answer_items(api_key: str, *, target: int = 7) -> List[Dict[str, Any]]:
    """Force-collect type-answer primary payloads until we have `target` items."""
    from app.features.hatch_courses.post_read_check_generation import (
        extract_read_lesson_text,
        normalize_post_read_check,
    )
    from app.prompts.loader import render_prompt

    items: List[Dict[str, Any]] = []
    for module, lesson, payload in TYPE_ANSWER_SEED_READS:
        if len(items) >= target:
            break
        lesson_text = extract_read_lesson_text(payload)
        base = render_prompt(
            "hatch/generation/post_read_check.j2",
            {
                "lesson_title": lesson,
                "module_title": module,
                "lesson_text": lesson_text,
                "company_context": COMPANY,
            },
        ).strip()
        force = (
            "\n\nFORCE FOR THIS RUN:\n"
            "- Exactly 3 items.\n"
            "- Item 1 MUST be checkpoint_type_answer with 4-6 acceptedAnswers "
            "(canonical + natural paraphrases/synonyms) AND 1-3 keywords.\n"
            "- Items 2 and 3 can be any allowed types.\n"
            "Every primary/alternate needs a real explanation."
        )
        messages = [
            {
                "role": "system",
                "content": "You write Hatch Coach checks. Return ONLY valid JSON.",
            },
            {"role": "user", "content": base + force},
        ]
        for attempt in range(3):
            raw = await _llm_json(api_key, messages, temperature=0.35)
            pack = normalize_post_read_check(raw, allow_salvage=False)
            if not pack:
                messages = messages + [
                    {
                        "role": "assistant",
                        "content": json.dumps(raw),
                    },
                    {
                        "role": "user",
                        "content": (
                            "Fix JSON. Item 1 must be checkpoint_type_answer with "
                            "acceptedAnswers paraphrases + explanation."
                        ),
                    },
                ]
                continue
            for it in pack.get("items") or []:
                if it.get("type") != "checkpoint_type_answer":
                    continue
                primary = it.get("primary") or {}
                answers = primary.get("acceptedAnswers") or []
                if not isinstance(answers, list) or len(answers) < 1:
                    continue
                items.append(
                    {
                        "module": module,
                        "lesson": lesson,
                        "taughtPoint": it.get("taughtPoint"),
                        "prompt": primary.get("prompt"),
                        "acceptedAnswers": answers,
                        "keywords": primary.get("keywords") or [],
                        "explanation": primary.get("explanation"),
                    }
                )
                print(
                    f"  type_answer #{len(items)} from {lesson}: "
                    f"answers={len(answers)} keywords={len(primary.get('keywords') or [])}"
                )
                if len(items) >= target:
                    return items
            break
    return items


async def invent_learner_paraphrases(
    api_key: str, item: Dict[str, Any]
) -> List[str]:
    """Ask the model for correct-but-differently-worded learner answers."""
    messages = [
        {
            "role": "system",
            "content": (
                "You simulate sales trainees answering a short typed question. "
                "Return ONLY JSON."
            ),
        },
        {
            "role": "user",
            "content": (
                "Invent 4 plausible learner answers that are SEMANTICALLY CORRECT "
                "(same meaning as the accepted answers / explanation) but use "
                "DIFFERENT everyday wording — not copies of the accepted list.\n"
                "Write like a real sales trainee typing a short answer (under 12 words). "
                "Do NOT use thesaurus-max synonyms that obscure the meaning "
                "(e.g. do not replace 'observation' with 'remark').\n\n"
                f"PROMPT: {item.get('prompt')}\n"
                f"ACCEPTED ANSWERS: {json.dumps(item.get('acceptedAnswers'))}\n"
                f"KEYWORDS: {json.dumps(item.get('keywords') or [])}\n"
                f"EXPLANATION: {item.get('explanation')}\n\n"
                'Return JSON: {"answers":["...","...","...","..."]}'
            ),
        },
    ]
    raw = await _llm_json(api_key, messages, temperature=0.7)
    answers = raw.get("answers") if isinstance(raw, dict) else None
    if not isinstance(answers, list):
        return []
    out = []
    accepted_norm = {normalize_checkpoint_answer(a) for a in (item.get("acceptedAnswers") or [])}
    for a in answers:
        if not isinstance(a, str) or not a.strip():
            continue
        # Drop near-exact copies of accepted list for a stricter FN test
        if normalize_checkpoint_answer(a) in accepted_norm:
            continue
        out.append(a.strip())
    return out[:4]


async def measure_false_negatives(api_key: str) -> Dict[str, Any]:
    print("\n=== 1) TYPE-ANSWER FALSE-NEGATIVE TEST ===")
    from app.features.hatch_courses.ai_content_generator import (
        widen_type_answer_accepted_answers,
    )

    items = await collect_type_answer_items(api_key, target=7)
    rows = []
    total = 0
    fn_v1 = 0
    fn_v2 = 0
    for item in items:
        widened = widen_type_answer_accepted_answers(
            {
                "prompt": item.get("prompt"),
                "acceptedAnswers": item.get("acceptedAnswers") or [],
                "keywords": item.get("keywords") or [],
            }
        )
        item = {
            **item,
            "acceptedAnswers": widened["acceptedAnswers"],
            "keywords": widened.get("keywords") or [],
        }
        paraphrases = await invent_learner_paraphrases(api_key, item)
        # Ensure at least 3 by adding light human-style variants if model returned few
        while len(paraphrases) < 3 and item.get("acceptedAnswers"):
            base = item["acceptedAnswers"][0]
            paraphrases.append(f"Basically {base.lower()}")
            if len(paraphrases) >= 3:
                break
        detail = []
        for p in paraphrases:
            ok_new = grade_type_answer(p, item["acceptedAnswers"], item.get("keywords"))
            ok_old = grade_type_answer_v1_strict(
                p, item["acceptedAnswers"], item.get("keywords")
            )
            total += 1
            if not ok_new:
                fn_v1 += 1
            if not ok_old:
                fn_v2 += 1
            detail.append({"answer": p, "pass_new": ok_new, "pass_old_strict": ok_old})
            print(
                f"  [{item['lesson'][:28]}] {p!r} -> new={ok_new} old_strict={ok_old}"
            )
        rows.append({**item, "paraphrases": detail})
    summary = {
        "type_answer_items": len(items),
        "paraphrase_trials": total,
        "false_negatives_new_grader": fn_v1,
        "false_negative_rate_new": round(fn_v1 / total, 4) if total else None,
        "false_negatives_old_strict": fn_v2,
        "false_negative_rate_old_strict": round(fn_v2 / total, 4) if total else None,
        "items": rows,
    }
    print(
        f"\nFN rate NEW grader={summary['false_negative_rate_new']} "
        f"({fn_v1}/{total}); old strict={summary['false_negative_rate_old_strict']} ({fn_v2}/{total})"
    )
    return summary


async def measure_natural_mix(api_key: str) -> Dict[str, Any]:
    print("\n=== 2) NATURAL TYPE MIX (no forcing) ===")
    from app.features.hatch_courses.post_read_check_generation import (
        generate_post_read_check_for_read,
        pack_covers_three_axes,
        pack_has_salvage_explanation,
        validate_post_read_check,
    )

    sem = asyncio.Semaphore(4)
    type_counts: Counter = Counter()
    pack_rows = []
    placeholder = 0
    salvage = 0
    tf_items = 0
    tf_valid = 0
    tf_salvage = 0
    three_axis_packs = 0

    async def one(module: str, lesson: str, payload: Dict[str, Any]):
        nonlocal placeholder, salvage, tf_items, tf_valid, tf_salvage, three_axis_packs
        async with sem:
            pack, ph = await generate_post_read_check_for_read(
                api_key=api_key,
                read_payload=payload,
                lesson_title=lesson,
                module_title=module,
                company_context=COMPANY,
                semaphore=None,
            )
        ok, reason = validate_post_read_check(pack)
        types = [it.get("type") for it in pack.get("items") or []]
        if ph:
            placeholder += 1
        if pack_has_salvage_explanation(pack):
            salvage += 1
        if pack_covers_three_axes(pack):
            three_axis_packs += 1
        for t in types:
            type_counts[t] += 1
        # Spot-check true/false payload quality when present
        for it in pack.get("items") or []:
            if it.get("type") != "checkpoint_true_false":
                continue
            tf_items += 1
            primary = (it.get("variants") or [{}])[0] if isinstance(it.get("variants"), list) else {}
            if isinstance(it.get("primary"), dict):
                primary = it["primary"]
            statement = str(primary.get("statement") or "").strip()
            correct = primary.get("correct")
            expl = str(primary.get("explanation") or "").strip()
            salvage_hit = "Quick check:" in expl or expl.startswith("Quick check")
            if salvage_hit:
                tf_salvage += 1
            if statement and isinstance(correct, bool) and expl and not salvage_hit:
                tf_valid += 1
            print(
                f"    T/F: correct={correct!r} salvage={salvage_hit} "
                f"stmt={statement[:60]!r}"
            )
        print(f"  {lesson}: ph={ph} axes3={pack_covers_three_axes(pack)} types={types}")
        return {
            "module": module,
            "lesson": lesson,
            "from_placeholder": ph,
            "valid": ok,
            "reason": reason,
            "has_salvage": pack_has_salvage_explanation(pack),
            "covers_three_axes": pack_covers_three_axes(pack),
            "types": types,
        }

    results = await asyncio.gather(
        *[one(m, l, p) for m, l, p in READS_FOR_MIX], return_exceptions=True
    )
    for r in results:
        if isinstance(r, Exception):
            print("ERROR", r)
            continue
        pack_rows.append(r)

    total_items = sum(type_counts.values()) or 1
    ALL_TYPES = [
        "checkpoint_fill_blank",
        "checkpoint_traffic_light",
        "checkpoint_predict_reveal",
        "checkpoint_tune_the_line",
        "checkpoint_build_response",
        "checkpoint_circle_category",
        "checkpoint_rank_priority",
        "checkpoint_mcq",
        "checkpoint_true_false",
        "checkpoint_type_answer",
    ]
    mix = {
        t: {
            "count": type_counts.get(t, 0),
            "share": round(type_counts.get(t, 0) / total_items, 4),
        }
        for t in ALL_TYPES
    }
    # Also include any unexpected types
    for t, c in type_counts.items():
        if t not in mix:
            mix[t] = {"count": c, "share": round(c / total_items, 4)}
    summary = {
        "reads": len(pack_rows),
        "total_items": sum(type_counts.values()),
        "placeholder_packs": placeholder,
        "salvage_packs": salvage,
        "type_counts": {t: type_counts.get(t, 0) for t in ALL_TYPES},
        "type_mix": mix,
        "stage4_new_type_shares": {
            "checkpoint_mcq": mix.get("checkpoint_mcq", {}).get("share", 0),
            "checkpoint_true_false": mix.get("checkpoint_true_false", {}).get("share", 0),
            "checkpoint_type_answer": mix.get("checkpoint_type_answer", {}).get("share", 0),
            "checkpoint_rank_priority": mix.get("checkpoint_rank_priority", {}).get("share", 0),
        },
        "true_false_quality": {
            "items": tf_items,
            "valid_non_salvage": tf_valid,
            "salvage_explanations": tf_salvage,
        },
        "packs": pack_rows,
        "balance": {
            "max_share": max((info["share"] for info in mix.values()), default=0),
            "min_nonzero_share": min(
                (info["share"] for info in mix.values() if info["count"] > 0),
                default=0,
            ),
            "types_present": sum(1 for info in mix.values() if info["count"] > 0),
            "types_zero": [t for t, info in mix.items() if info["count"] == 0],
            "three_axis_packs": three_axis_packs,
            "three_axis_pack_rate": round(three_axis_packs / max(len(pack_rows), 1), 4),
        },
    }
    print("\nType mix (all 10):")
    for t in ALL_TYPES:
        info = mix[t]
        print(f"  {t}: {info['count']} ({info['share']*100:.1f}%)")
    print(
        f"placeholder={placeholder}/{len(pack_rows)} salvage={salvage}/{len(pack_rows)}"
    )
    print(
        f"T/F quality: items={tf_items} valid={tf_valid} salvage_expl={tf_salvage}"
    )
    print(
        f"balance: present={summary['balance']['types_present']}/10 "
        f"max={summary['balance']['max_share']*100:.1f}% "
        f"three_axis={three_axis_packs}/{len(pack_rows)} "
        f"zero={summary['balance']['types_zero']}"
    )
    return summary


async def main() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("OPENAI_API_KEY missing")
        return 1

    fn = await measure_false_negatives(api_key)
    mix = await measure_natural_mix(api_key)
    out = {"false_negatives": fn, "natural_mix": mix}
    path = ROOT / "scripts" / "output" / "type_answer_quality_measure.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=2))
    print(f"\nWrote {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
