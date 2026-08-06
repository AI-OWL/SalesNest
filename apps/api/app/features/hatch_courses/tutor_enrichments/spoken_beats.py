"""
Spoken coach beats for Hatch read blocks (new course generation).

Structure per screen:
  open  — coach framing (LLM)
  teach — 1–2 VERBATIM highlight sentences from on-screen body (LLM pick + validate)
  close — coach transition (LLM)

Flat `spokenBeats: string[]` stays the runtime TTS contract.
Optional `spokenBeatPlan` stores role-tagged beats for pacing / UI.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.features.hatch_ai.llm import openai_chat_json
from app.lib.human_copy import strip_dash_punctuation

logger = logging.getLogger(__name__)

COACH_BEATS_SYSTEM = """You are generating the spoken narration for a single read-block screen in a coaching app.
The rep is being walked through a lesson by a tutor who feels like a real coach, not a narrator reading text aloud.

Teacher voice (tone guidelines — vary wording; do not copy these examples verbatim every time):
- Opening a section: invite attention like an instructor starting a beat
  ("Let's lock this in." / "Here's the move that matters." / "Watch how this shows up on a call.").
  Orient the learner; do not summarize the whole screen.
- Closing a section: hand off cleanly based on Handoff mode below.
  continue_reading → keep-going energy ("Alright. Let's keep going.").
  practice → only then invite application ("Alright. Let's put that to use.").
  Never invent the next step.
- Sound like a patient teacher: short sentences, "you/your", concrete, calm confidence.
  Avoid system-message tone ("Error", "Incorrect", "Please proceed", "As an AI").

Generate three parts:

1. "open": ONE short sentence a coach says right before teaching this content.
   Orient the rep to what is about to happen in the coach's own voice, not a summary of the content.
   - teaching/explanation screens: frame as something to learn or lock in
     (e.g. "Let's look at how this shows up on a real call.")
   - example/demonstration screens: frame as something to watch or observe
     (e.g. "Now take a look at how this plays out.")
   Never restate the screen title. Never start with "In this section" or "This lesson covers."

2. "teach": array of 1 to 2 sentences copied VERBATIM from the on-screen body candidates.
   Pick the sentence(s) that carry the core teaching point or key outcome/capability claim.
   Do not paraphrase. Do not invent. If nothing stands alone confidently, return [].

3. "close": ONE short sentence that transitions the rep out of this screen.
   You MUST follow the Handoff mode given in the user message. Do not invent a different next step.
   - handoff=continue_reading: another read/teaching screen is next.
     Use keep-going framing only (e.g. "Alright. Let's keep going." / "Solid. On to the next idea.").
     NEVER say apply / practice / put that to use / checkpoint / quiz / try this.
   - handoff=examples: an example/contrast screen is next.
     Set up observing contrast (e.g. "Next, let's see two different ways to handle this.").
   - handoff=practice: a checkpoint, guided activity, or quiz is genuinely next.
     Clean practice handoff only (e.g. "Alright. Let's put that to use.").
     Do not name quiz mechanics or say "try again".
   - handoff=assessment: module assessment is next — calm handoff, no quiz tease.
   - handoff=complete / none: reinforce the idea briefly; no fake next step.

Rules:
- open/close: one sentence each, roughly under 15 words, spoken length.
- Consistent warm coach voice (you/your). Everyday words. No buzzwords. No "As an AI".
- No hyphens joining words (write "follow up" not "follow-up").
- Never use em dashes (—), en dashes (–), or spaced hyphens as punctuation. Use periods or commas.
- Never invent facts. Never invent UI buttons, retries, or interactions that are not on screen.
- Never generate quiz/checkpoint/assessment language unless handoff=practice or handoff=assessment.
- teach[] items MUST be exact copies of provided body candidate sentences.

OUTPUT JSON only:
{ "open": "…", "teach": ["…"], "close": "…" }
"""

# Handoff kinds for close-beat wording (must match what the learner actually sees next).
HANDOFF_CONTINUE = "continue_reading"
HANDOFF_EXAMPLES = "examples"
HANDOFF_PRACTICE = "practice"
HANDOFF_ASSESSMENT = "assessment"
HANDOFF_COMPLETE = "complete"
HANDOFF_NONE = "none"

_PRACTICE_CLOSE_FORBIDDEN = re.compile(
    r"\b("
    r"put (that|this|it) to (use|work)|"
    r"apply (this|it|that|these|those)|"
    r"next up|"
    r"try this|"
    r"your turn to practice|"
    r"time to practice|"
    r"checkpoint|"
    r"quiz|"
    r"guided practice|"
    r"test yourself|"
    r"check your understanding|"
    r"in your team discussions"
    r")\b",
    re.I,
)

_AFFORDANCE_FORBIDDEN = re.compile(
    r"\b("
    r"try again|"
    r"hit(?: the)? retry|"
    r"press(?: the)? (?:retry|try again|continue|submit|next)(?: button)?|"
    r"click(?: the)? (?:retry|try again|continue|submit|button)|"
    r"tap(?: the)? (?:retry|try again|button)|"
    r"use the (?:retry|try again) button|"
    r"(?:retry|try again) button|"
    r"hit continue|"
    r"press continue"
    r")\b",
    re.I,
)


def is_read_block_type(block_type: str) -> bool:
    bt = (block_type or "").strip().lower()
    return bt == "read" or bt == "reading" or bt.startswith("read_")


def split_body_into_sentences(body: str) -> List[str]:
    text = (body or "").strip()
    if not text:
        return []
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n+", " ", text).strip()
    text = re.sub(r"^#{1,6}\s+", "", text)
    text = re.sub(r"\s+#{1,6}\s+", ". ", text)
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", text)
    return [p.strip() for p in parts if p.strip()]


def _clean_bookend(raw: str) -> str:
    text = (raw or "").strip()
    text = re.sub(r"^[-•*\d.)\s]+", "", text).strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1].strip()
    text = strip_dash_punctuation(text)
    return re.sub(r"\s+", " ", text).strip()


def _norm_match(text: str) -> str:
    t = (text or "").lower().strip()
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"[\"'“”‘’]", "", t)
    return t


def resolve_coach_screen_role(
    block_type: str,
    *,
    block_flow: Optional[Sequence[str]] = None,
    block_index: int = 0,
    payload: Optional[Dict[str, Any]] = None,
) -> str:
    """Return 'teaching' or 'examples' for coach bookend tone."""
    bt = (block_type or "").strip().lower()
    if "example" in bt:
        return "examples"
    if block_flow is not None:
        try:
            from app.features.hatch_courses.course_pedagogy import classify_read_screen

            if classify_read_screen(list(block_flow), block_index) == "examples":
                return "examples"
        except Exception:
            pass
    raw = payload if isinstance(payload, dict) else {}
    if raw.get("goodExample") or raw.get("good_example") or raw.get("cards"):
        return "examples"
    moments = raw.get("moments")
    if isinstance(moments, list):
        kinds = {
            str(m.get("kind") or "").lower()
            for m in moments
            if isinstance(m, dict)
        }
        if kinds & {"quote", "avoid"} and "point" not in kinds:
            return "examples"
    return "teaching"


def classify_next_handoff(next_block_type: str | None) -> str:
    """Map the actual next block_type to a close-beat handoff mode."""
    bt = (next_block_type or "").strip().lower()
    if not bt:
        return HANDOFF_NONE
    if bt in ("complete", "module_complete"):
        return HANDOFF_COMPLETE
    if bt.startswith("module_assessment"):
        return HANDOFF_ASSESSMENT
    if (
        bt.startswith("checkpoint_")
        or bt.startswith("activity_")
        or bt == "quiz"
        or bt.startswith("quiz_")
    ):
        return HANDOFF_PRACTICE
    if is_read_block_type(bt):
        if "example" in bt:
            return HANDOFF_EXAMPLES
        return HANDOFF_CONTINUE
    if "example" in bt:
        return HANDOFF_EXAMPLES
    return HANDOFF_CONTINUE


def describe_next_handoff(next_block_type: str | None, handoff: str) -> str:
    """Human-readable next-screen line for the LLM user prompt."""
    bt = (next_block_type or "").strip()
    labels = {
        HANDOFF_CONTINUE: "another teaching/read screen (NOT practice)",
        HANDOFF_EXAMPLES: "an examples / contrast screen",
        HANDOFF_PRACTICE: "a checkpoint, guided activity, or quiz",
        HANDOFF_ASSESSMENT: "a module assessment",
        HANDOFF_COMPLETE: "the module complete screen",
        HANDOFF_NONE: "nothing further (end of this thread)",
    }
    label = labels.get(handoff, labels[HANDOFF_CONTINUE])
    if bt:
        return f"type={bt}; handoff={handoff}; meaning={label}"
    return f"handoff={handoff}; meaning={label}"


def _fallback_open(screen_role: str, heading: str) -> str:
    h = (heading or "").strip().rstrip(".")
    if screen_role == "examples":
        return "Now take a look at how this plays out."
    if h:
        topic = h[0].lower() + h[1:] if h else "this"
        # Keep under ~15 words; avoid restating a long title.
        if len(topic.split()) <= 6:
            return f"Let's look at how {topic} shows up on a real call."
        return "Let's lock in the key idea here."
    return "Let's lock in the key idea here."


def _fallback_close(
    *,
    handoff: str = HANDOFF_CONTINUE,
    leads_to_checkpoint: bool = False,
    next_screen_hint: str = "",
    teach_lines: Optional[List[str]] = None,
) -> str:
    del teach_lines
    # Legacy callers may still pass leads_to_checkpoint / string hints.
    mode = (handoff or "").strip() or HANDOFF_CONTINUE
    if leads_to_checkpoint and mode == HANDOFF_CONTINUE:
        mode = HANDOFF_PRACTICE
    hint = (next_screen_hint or "").strip().lower()
    if mode == HANDOFF_CONTINUE and hint:
        if "example" in hint:
            mode = HANDOFF_EXAMPLES
        elif hint.startswith("checkpoint") or hint.startswith("activity") or hint == "quiz":
            mode = HANDOFF_PRACTICE
        elif hint.startswith("module_assessment"):
            mode = HANDOFF_ASSESSMENT

    if mode == HANDOFF_PRACTICE:
        return "Alright. Let's put that to use."
    if mode == HANDOFF_EXAMPLES:
        return "Next, let's see two different ways to handle this."
    if mode == HANDOFF_ASSESSMENT:
        return "Alright. When you're ready, we'll take this live."
    if mode == HANDOFF_COMPLETE:
        return "Nice work locking that in."
    if mode == HANDOFF_NONE:
        return "Solid. Hold onto that."
    # continue_reading (and unknown): never tease practice
    return "Alright. Let's keep going."


def _sanitize_close_for_handoff(close: str, handoff: str) -> str:
    """Replace closes that promise the wrong next-screen type."""
    cleaned = _clean_bookend(close)
    if not cleaned:
        return _fallback_close(handoff=handoff)
    mode = (handoff or HANDOFF_CONTINUE).strip() or HANDOFF_CONTINUE
    if mode != HANDOFF_PRACTICE and _PRACTICE_CLOSE_FORBIDDEN.search(cleaned):
        return _fallback_close(handoff=mode)
    if mode == HANDOFF_PRACTICE:
        low = cleaned.lower()
        if any(
            x in low
            for x in (
                "quiz",
                "multiple choice",
                "fill in the blank",
                "what would you",
                "try again",
            )
        ):
            return _fallback_close(handoff=HANDOFF_PRACTICE)
    if _AFFORDANCE_FORBIDDEN.search(cleaned):
        return _fallback_close(handoff=mode)
    return cleaned


def _sanitize_affordance_line(text: str, *, fallback: str) -> str:
    """Drop lines that invent buttons / retry controls the UI does not have."""
    cleaned = _clean_bookend(text)
    if not cleaned:
        return fallback
    if _AFFORDANCE_FORBIDDEN.search(cleaned):
        return fallback
    return cleaned


def _pick_fallback_teach(candidates: List[str]) -> List[str]:
    """Skip-if-not-confident: only keep meaty standalone sentences."""
    scored: List[Tuple[int, str]] = []
    for s in candidates:
        t = s.strip()
        if len(t) < 48:
            continue
        if len(t) > 220:
            continue
        # Prefer outcome / capability language lightly.
        score = len(t)
        low = t.lower()
        if any(k in low for k in ("help", "so that", "outcome", "because", "when you")):
            score += 40
        scored.append((score, t))
    scored.sort(key=lambda x: -x[0])
    return [s for _, s in scored[:2]]


def _validate_teach_picks(
    picks: Any,
    candidates: List[str],
) -> List[str]:
    if not isinstance(picks, list) or not candidates:
        return []
    cand_norm = {_norm_match(c): c for c in candidates}
    out: List[str] = []
    for raw in picks[:2]:
        if not isinstance(raw, str):
            continue
        cleaned = _clean_bookend(raw)
        if not cleaned:
            continue
        key = _norm_match(cleaned)
        if key in cand_norm:
            out.append(cand_norm[key])
            continue
        # Allow near-exact: candidate contains pick or pick contains candidate start.
        matched = None
        for ck, cv in cand_norm.items():
            if key in ck or ck in key:
                matched = cv
                break
            if key[:40] and key[:40] in ck:
                matched = cv
                break
        if matched:
            out.append(matched)
    # Dedupe preserve order
    seen = set()
    unique: List[str] = []
    for s in out:
        k = _norm_match(s)
        if k in seen:
            continue
        seen.add(k)
        unique.append(s)
    return unique


def flatten_spoken_beat_plan(plan: Dict[str, Any]) -> List[str]:
    """open + teach[] + close → flat TTS list."""
    beats: List[str] = []
    open_line = _clean_bookend(str(plan.get("open") or ""))
    if open_line:
        beats.append(open_line)
    teach = plan.get("teach")
    if isinstance(teach, list):
        for t in teach:
            line = _clean_bookend(str(t or ""))
            if line:
                beats.append(line)
    close_line = _clean_bookend(str(plan.get("close") or ""))
    if close_line:
        beats.append(close_line)
    lint_overlong_coach_beats(beats, context="flatten_spoken_beat_plan")
    return beats


# Prefer teach beats ≤ this length; longer units should be paginated client-side.
COACH_CLEAN_BEAT_MAX_LEN = 220


def lint_overlong_coach_beats(
    beats: List[str],
    *,
    context: str = "",
    max_len: int = COACH_CLEAN_BEAT_MAX_LEN,
) -> List[Dict[str, Any]]:
    """
    Flag beats that exceed the clean spoken length.
    Does not truncate — pagination must split content earlier.
    """
    over: List[Dict[str, Any]] = []
    for i, raw in enumerate(beats):
        text = (raw or "").strip()
        if len(text) <= max_len:
            continue
        row = {
            "index": i,
            "length": len(text),
            "preview": text[:48],
        }
        over.append(row)
    if over:
        logger.warning(
            "[coach-beats] overlong_beats context=%s max_len=%s count=%s beats=%s",
            context or "unknown",
            max_len,
            len(over),
            over,
        )
    return over


def spoken_beat_plan_rows(plan: Dict[str, Any]) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    open_line = _clean_bookend(str(plan.get("open") or ""))
    if open_line:
        rows.append({"role": "open", "text": open_line})
    teach = plan.get("teach")
    if isinstance(teach, list):
        for t in teach:
            line = _clean_bookend(str(t or ""))
            if line:
                rows.append({"role": "teach", "text": line})
    close_line = _clean_bookend(str(plan.get("close") or ""))
    if close_line:
        rows.append({"role": "close", "text": close_line})
    return rows


async def generate_spoken_beat_plan(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]] = None,
    lesson_title: Optional[str] = None,
    screen_role: str = "teaching",
    leads_to_checkpoint: bool = False,
    next_screen_hint: str = "",
    next_block_type: str = "",
    handoff: str = "",
) -> Dict[str, Any]:
    """
    Build {open, teach[], close} for one screen.
    teach[] are verbatim body candidates only.
    close wording is constrained by the actual next-screen handoff.
    """
    heading = (heading or "").strip()
    body = (body or "").strip()
    item_lines = [str(i).strip() for i in (items or []) if str(i).strip()]

    if not body and item_lines:
        body = " ".join(
            line if line.endswith((".", "!", "?")) else f"{line}." for line in item_lines
        )

    candidates = split_body_into_sentences(body)
    if not candidates and body:
        candidates = [body]
    if item_lines and len(item_lines) > len(candidates):
        candidates = [
            line if line.endswith((".", "!", "?")) else f"{line}." for line in item_lines
        ]

    role = "examples" if screen_role == "examples" else "teaching"
    resolved_handoff = (handoff or "").strip()
    if not resolved_handoff:
        if leads_to_checkpoint:
            resolved_handoff = HANDOFF_PRACTICE
        elif next_block_type:
            resolved_handoff = classify_next_handoff(next_block_type)
        elif next_screen_hint:
            resolved_handoff = classify_next_handoff(next_screen_hint)
        else:
            resolved_handoff = HANDOFF_CONTINUE

    open_fb = _fallback_open(role, heading)
    teach_fb = _pick_fallback_teach(candidates)
    close_fb = _fallback_close(
        handoff=resolved_handoff,
        leads_to_checkpoint=leads_to_checkpoint,
        next_screen_hint=next_screen_hint or next_block_type,
        teach_lines=teach_fb,
    )

    if not body and not heading and not candidates:
        return {"open": open_fb, "teach": [], "close": close_fb}

    user_parts = [
        f"Screen role: {role}",
        f"Handoff mode: {resolved_handoff}",
        f"Next screen: {describe_next_handoff(next_block_type or next_screen_hint, resolved_handoff)}",
        f"Leads directly into practice (checkpoint/activity/quiz): "
        f"{'yes' if resolved_handoff == HANDOFF_PRACTICE else 'no'}",
    ]
    if lesson_title:
        user_parts.append(f"Module/lesson title (do not restate): {lesson_title.strip()}")
    if heading:
        user_parts.append(f"Section heading (do not restate as the open line): {heading}")
    if body:
        user_parts.append(f"On-screen body (context):\n{body}")
    if candidates:
        numbered = "\n".join(f"{i + 1}. {c}" for i, c in enumerate(candidates))
        user_parts.append(
            "Body candidate sentences for teach[] — copy verbatim only:\n" + numbered
        )
    user_parts.append(
        'Return JSON: { "open": "...", "teach": ["..."], "close": "..." }'
    )

    plan = {"open": open_fb, "teach": teach_fb, "close": close_fb}
    try:
        raw: Dict[str, Any] = await openai_chat_json(
            COACH_BEATS_SYSTEM,
            "\n\n".join(user_parts),
            temperature=0.45,
            timeout=30.0,
        )
        o = _clean_bookend(str(raw.get("open") or raw.get("opening") or ""))
        c = _clean_bookend(str(raw.get("close") or raw.get("closing") or ""))
        teach = _validate_teach_picks(raw.get("teach"), candidates)
        if o:
            # Reject title-echo opens.
            if heading and _norm_match(o) == _norm_match(heading):
                o = open_fb
            if o.lower().startswith(("in this section", "this lesson covers", "this section")):
                o = open_fb
            plan["open"] = o
        plan["teach"] = teach if teach is not None else teach_fb
        # If model returned empty teach, keep empty (skip-if-not-confident) unless
        # we have a strong fallback.
        if not plan["teach"] and teach_fb:
            # Only use fallback when model omitted teach entirely / invalid picks.
            if not isinstance(raw.get("teach"), list):
                plan["teach"] = teach_fb
        if c:
            plan["close"] = _sanitize_close_for_handoff(c, resolved_handoff)
        else:
            plan["close"] = close_fb
    except Exception:
        logger.exception("spoken beat plan generation failed; using fallbacks")

    return plan


async def generate_spoken_beats(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]] = None,
    lesson_title: Optional[str] = None,
    tease_checkpoint: bool = False,
    screen_role: str = "teaching",
    leads_to_checkpoint: bool = False,
    next_screen_hint: str = "",
    next_block_type: str = "",
    handoff: str = "",
) -> List[str]:
    """Build flat spokenBeats: [open] + teach highlights + [close]."""
    if tease_checkpoint:
        leads_to_checkpoint = True
    plan = await generate_spoken_beat_plan(
        heading=heading,
        body=body,
        items=items,
        lesson_title=lesson_title,
        screen_role=screen_role,
        leads_to_checkpoint=leads_to_checkpoint,
        next_screen_hint=next_screen_hint,
        next_block_type=next_block_type,
        handoff=handoff,
    )
    return flatten_spoken_beat_plan(plan)


def _moments_body(moments: Any) -> str:
    if not isinstance(moments, list):
        return ""
    parts: List[str] = []
    for m in moments:
        if isinstance(m, str) and m.strip():
            parts.append(m.strip())
            continue
        if not isinstance(m, dict):
            continue
        kind = str(m.get("kind") or "").strip().lower()
        for key in ("label", "text", "body", "content"):
            val = m.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        caption = m.get("caption")
        if isinstance(caption, str) and caption.strip():
            from .short_reads import is_meta_caption

            if kind in ("quote", "avoid") and not is_meta_caption(caption):
                parts.append(caption.strip())
    return " ".join(parts)


def _paragraph_blocks_body(blocks: Any) -> str:
    """Flatten read.blocks (paragraph / steps / rule / example_pair) into speakable text."""
    if not isinstance(blocks, list):
        return ""
    parts: List[str] = []
    for b in blocks:
        if isinstance(b, str) and b.strip():
            parts.append(b.strip())
            continue
        if not isinstance(b, dict):
            continue
        for key in ("content", "body", "text", "ruleLabel", "label", "heading", "title"):
            val = b.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        steps = b.get("steps")
        if isinstance(steps, list):
            for step in steps:
                line = ""
                if isinstance(step, str) and step.strip():
                    line = step.strip()
                elif isinstance(step, dict):
                    for sk in ("text", "content", "body", "label"):
                        sv = step.get(sk)
                        if isinstance(sv, str) and sv.strip():
                            line = sv.strip()
                            break
                if line:
                    parts.append(line if line.endswith((".", "!", "?")) else f"{line}.")
        for key in ("good", "bad", "goodExample", "badExample"):
            val = b.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        items = b.get("items")
        if isinstance(items, list):
            for item in items:
                if isinstance(item, str) and item.strip():
                    line = item.strip()
                    parts.append(line if line.endswith((".", "!", "?")) else f"{line}.")
    return " ".join(parts)


def _columns_body(columns: Any) -> tuple[str, str, List[str]]:
    """Company DNA who-we-are columns → heading, body, items."""
    if not isinstance(columns, list) or not columns:
        return "", "", []
    headings: List[str] = []
    bodies: List[str] = []
    items: List[str] = []
    for col in columns:
        if not isinstance(col, dict):
            continue
        h = col.get("heading")
        if isinstance(h, str) and h.strip():
            headings.append(h.strip())
        for key in ("body", "text", "content"):
            val = col.get(key)
            if isinstance(val, str) and val.strip():
                bodies.append(val.strip())
        for key in (
            "introduceItems",
            "explainItems",
            "focusItems",
            "items",
        ):
            raw = col.get(key)
            if isinstance(raw, list):
                items.extend(str(i).strip() for i in raw if str(i).strip())
        for key in ("introduceLabel", "explainLabel", "focusLabel"):
            val = col.get(key)
            if isinstance(val, str) and val.strip():
                bodies.append(val.strip())
    heading = headings[0] if len(headings) == 1 else " · ".join(headings[:3])
    return heading, " ".join(bodies), items


def _learning_items_body(items: Any) -> str:
    if not isinstance(items, list):
        return ""
    parts: List[str] = []
    for item in items:
        if isinstance(item, str) and item.strip():
            parts.append(item.strip())
            continue
        if not isinstance(item, dict):
            continue
        for key in ("text", "body", "content", "title", "heading", "label"):
            val = item.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
    return " ".join(parts)


def _extract_section_source(section: Dict[str, Any]) -> tuple[str, str, List[str]]:
    heading = ""
    for key in ("heading", "title", "label"):
        val = section.get(key)
        if isinstance(val, str) and val.strip():
            heading = val.strip()
            break

    body = ""
    if isinstance(section.get("body"), str) and section["body"].strip():
        body = section["body"].strip()
    elif isinstance(section.get("text"), str) and section["text"].strip():
        body = section["text"].strip()
    elif isinstance(section.get("content"), str) and section["content"].strip():
        body = section["content"].strip()
    else:
        body = _moments_body(section.get("moments"))
    if not body:
        body = _paragraph_blocks_body(section.get("blocks"))

    items: List[str] = []
    raw_items = section.get("items")
    if isinstance(raw_items, list):
        items = [str(i).strip() for i in raw_items if str(i).strip()]

    return heading, body, items


def _payload_narratable_source(payload: Dict[str, Any]) -> tuple[str, str, List[str]]:
    """Best-effort heading/body/items from any read payload shape."""
    title_hint = ""
    if isinstance(payload.get("title"), str):
        title_hint = payload["title"].strip()

    heading, body, items = _columns_body(payload.get("columns"))
    if body or items:
        return heading or title_hint, body, items

    body = _moments_body(payload.get("moments"))
    if not body:
        body = _paragraph_blocks_body(payload.get("blocks"))
    if not body and isinstance(payload.get("body"), str):
        body = payload["body"].strip()
    if not body:
        body = _learning_items_body(payload.get("learningContentItems"))
    if not body and isinstance(payload.get("tips"), list):
        tips = [str(t).strip() for t in payload["tips"] if str(t).strip()]
        body = " ".join(tips)
    for key in ("goodExample", "goodWhy", "badExample"):
        val = payload.get(key)
        if isinstance(val, str) and val.strip():
            body = f"{body} {val.strip()}".strip()
    bad_why = payload.get("badWhyItems")
    if isinstance(bad_why, list):
        body = f"{body} {' '.join(str(i).strip() for i in bad_why if str(i).strip())}".strip()

    return title_hint, body, items


def _payload_already_has_beats(payload: Dict[str, Any]) -> bool:
    """True when a real coach plan / multi-beat thread is already present."""
    plan = payload.get("spokenBeatPlan")
    if isinstance(plan, list) and len(plan) >= 2:
        return True

    def _rich(beats: Any) -> bool:
        if not isinstance(beats, list):
            return False
        cleaned = [b.strip() for b in beats if isinstance(b, str) and b.strip()]
        # open + teach + close, or at least open + teach / teach + close
        return len(cleaned) >= 3

    if _rich(payload.get("spokenBeats")):
        return True
    for key in ("sections", "reading_sections", "lesson_content"):
        sections = payload.get(key)
        if not isinstance(sections, list):
            continue
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            plan = sec.get("spokenBeatPlan")
            if isinstance(plan, list) and len(plan) >= 2:
                return True
            if _rich(sec.get("spokenBeats")):
                return True
    return False


def _stamp_beats(
    target: Dict[str, Any],
    beats: List[str],
    plan_rows: List[Dict[str, str]],
) -> None:
    if len(beats) >= 2:
        lint_overlong_coach_beats(beats, context="stamp_spoken_beats")
        target["spokenBeats"] = beats
    if len(plan_rows) >= 2:
        target["spokenBeatPlan"] = plan_rows


async def _beats_for_source(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]],
    lesson: str,
    screen_role: str,
    leads_to_checkpoint: bool,
    next_screen_hint: str,
    next_block_type: str = "",
    handoff: str = "",
) -> Tuple[List[str], List[Dict[str, str]]]:
    plan = await generate_spoken_beat_plan(
        heading=heading,
        body=body,
        items=items,
        lesson_title=lesson or None,
        screen_role=screen_role,
        leads_to_checkpoint=leads_to_checkpoint,
        next_screen_hint=next_screen_hint,
        next_block_type=next_block_type,
        handoff=handoff,
    )
    beats = flatten_spoken_beat_plan(plan)
    return beats, spoken_beat_plan_rows(plan)


async def attach_spoken_beats(
    payload: Dict[str, Any],
    *,
    lesson_title: str = "",
    tease_checkpoint: bool = False,
    screen_role: str = "teaching",
    leads_to_checkpoint: bool = False,
    next_screen_hint: str = "",
    next_block_type: str = "",
    handoff: str = "",
) -> Dict[str, Any]:
    """
    Attach spokenBeats (+ spokenBeatPlan) to a read-block payload.

    - Sectioned lessons: each section gets beats; top-level mirrors the first.
    - Moments / blocks-only: top-level beats from combined body.
    - Close beats use the real next-screen handoff (practice vs keep reading).
    """
    if not isinstance(payload, dict):
        return payload
    if _payload_already_has_beats(payload):
        return payload

    out = dict(payload)
    title_hint = ""
    if isinstance(out.get("title"), str):
        title_hint = out["title"].strip()
    lesson = (lesson_title or title_hint or "").strip()
    role = screen_role or resolve_coach_screen_role("read", payload=out)

    block_next = (next_block_type or next_screen_hint or "").strip()
    block_handoff = (handoff or "").strip() or classify_next_handoff(block_next)
    if leads_to_checkpoint or tease_checkpoint:
        block_handoff = HANDOFF_PRACTICE
    into_practice = block_handoff == HANDOFF_PRACTICE

    section_keys = ("sections", "reading_sections", "lesson_content")
    for key in section_keys:
        sections = out.get(key)
        if not isinstance(sections, list) or not sections:
            continue

        new_sections: List[Any] = []
        first_beats: Optional[List[str]] = None
        first_plan: Optional[List[Dict[str, str]]] = None
        dict_indices = [i for i, sec in enumerate(sections) if isinstance(sec, dict)]
        last_dict_i = dict_indices[-1] if dict_indices else -1
        for si, sec in enumerate(sections):
            if not isinstance(sec, dict):
                new_sections.append(sec)
                continue
            sec_out = dict(sec)
            existing = sec_out.get("spokenBeats")
            if isinstance(existing, list):
                cleaned_existing = [
                    str(b).strip() for b in existing if str(b).strip()
                ]
                # Keep only rich threads; rewrite bookend-only stubs (open+close).
                if len(cleaned_existing) >= 3 or (
                    isinstance(sec_out.get("spokenBeatPlan"), list)
                    and len(sec_out["spokenBeatPlan"]) >= 2
                ):
                    new_sections.append(sec_out)
                    if first_beats is None:
                        first_beats = cleaned_existing
                        plan = sec_out.get("spokenBeatPlan")
                        if isinstance(plan, list):
                            first_plan = [
                                p
                                for p in plan
                                if isinstance(p, dict) and str(p.get("text") or "").strip()
                            ]
                    continue

            heading, body, items = _extract_section_source(sec_out)
            if not body and not items and not heading:
                new_sections.append(sec_out)
                continue

            # Intermediate sections lead to more teaching in this block — never practice.
            if si == last_dict_i:
                sec_handoff = block_handoff
                sec_next = block_next
            else:
                sec_handoff = HANDOFF_CONTINUE
                sec_next = "read"

            try:
                beats, plan_rows = await _beats_for_source(
                    heading=heading,
                    body=body,
                    items=items or None,
                    lesson=lesson,
                    screen_role=role,
                    leads_to_checkpoint=bool(into_practice and si == last_dict_i),
                    next_screen_hint=sec_next,
                    next_block_type=sec_next,
                    handoff=sec_handoff,
                )
            except Exception:
                logger.exception("attach_spoken_beats section failed")
                beats, plan_rows = [], []

            if len(beats) >= 2:
                _stamp_beats(sec_out, beats, plan_rows)
                if first_beats is None:
                    first_beats = beats
                    first_plan = plan_rows
            new_sections.append(sec_out)

        out[key] = new_sections
        if first_beats and len(first_beats) >= 2:
            _stamp_beats(out, first_beats, first_plan or [])
            return out
        break

    heading, body, items = _payload_narratable_source(out)
    if not body and not items and not heading:
        return out

    try:
        beats, plan_rows = await _beats_for_source(
            heading=heading,
            body=body,
            items=items or None,
            lesson=lesson,
            screen_role=role,
            leads_to_checkpoint=into_practice,
            next_screen_hint=block_next,
            next_block_type=block_next,
            handoff=block_handoff,
        )
    except Exception:
        logger.exception("attach_spoken_beats top-level failed")
        beats, plan_rows = [], []

    if len(beats) >= 2:
        _stamp_beats(out, beats, plan_rows)
        for key in section_keys:
            sections = out.get(key)
            if not isinstance(sections, list) or not sections:
                continue
            patched: List[Any] = []
            for i, sec in enumerate(sections):
                if not isinstance(sec, dict):
                    patched.append(sec)
                    continue
                sec_out = dict(sec)
                existing = sec_out.get("spokenBeats")
                existing_len = (
                    len([b for b in existing if isinstance(b, str) and b.strip()])
                    if isinstance(existing, list)
                    else 0
                )
                if i == 0 or existing_len < 2:
                    _stamp_beats(sec_out, beats, plan_rows)
                patched.append(sec_out)
            out[key] = patched
            break
    return out


async def maybe_attach_spoken_beats(
    block_type: str,
    payload: Any,
    *,
    lesson_title: str = "",
    tease_checkpoint: bool = False,
    block_flow: Optional[Sequence[str]] = None,
    block_index: int = 0,
    next_screen_hint: str = "",
) -> Any:
    """Attach coach beats for read blocks and checkpoint/activity practice blocks."""
    if is_practice_block_type(block_type):
        return await maybe_attach_practice_spoken_beats(
            block_type,
            payload,
            lesson_title=lesson_title,
        )
    if not is_read_block_type(block_type):
        return payload
    if not isinstance(payload, dict):
        return payload
    try:
        from .short_reads import shorten_read_payload

        payload = shorten_read_payload(payload)
        flow = list(block_flow) if block_flow is not None else []
        next_bt = ""
        if flow and 0 <= block_index < len(flow) - 1:
            next_bt = str(flow[block_index + 1] or "").strip()
        hint = (next_screen_hint or "").strip() or next_bt
        handoff = classify_next_handoff(next_bt or hint)
        if tease_checkpoint:
            handoff = HANDOFF_PRACTICE
        role = resolve_coach_screen_role(
            block_type,
            block_flow=flow or None,
            block_index=block_index,
            payload=payload,
        )
        return await attach_spoken_beats(
            payload,
            lesson_title=lesson_title,
            tease_checkpoint=tease_checkpoint,
            screen_role=role,
            leads_to_checkpoint=handoff == HANDOFF_PRACTICE,
            next_screen_hint=hint,
            next_block_type=next_bt or hint,
            handoff=handoff,
        )
    except Exception:
        logger.exception("maybe_attach_spoken_beats failed for %s", block_type)
        return payload


# ── Checkpoint / activity practice coach ─────────────────────────────────────

PRACTICE_COACH_SYSTEM = """You are the spoken coach for a single practice screen (checkpoint or activity)
in a sales coaching app. The rep must do the task themselves. You brief them and react to answers.

Teacher voice (tone guidelines — vary wording; do not copy these examples verbatim every time):
- Opening practice: warm handoff into doing, not a lesson recap
  ("Alright. Your turn." / "Let's put that to work.").
  Second line: name the real action on this screen (choose, rank, sort, build, slide).
- Wrong answer: teach, don't scold. Point at the thinking miss, then nudge a better approach
  ("Not quite — that signals X. What would signal Y instead?").
  Never just say "incorrect" or "try again". Never reveal the answer.
- Correct answer: brief specific praise, then move-on energy
  ("That's it — you caught the real signal. Nice work.").
- Sound like a patient instructor, not a grading system.

UI affordances (critical — do not invent controls):
- There is NO separate "Try again" / Retry button.
- On a wrong answer, the learner stays on the same screen and can change their selection
  (retap a chip, re-rank, move a slider, rebuild chips, etc.).
- Never say "try again", "hit retry", "click continue", "press submit", or name any button.
- Never promise a flow that is not on this screen.

Generate JSON with:
1. "open": array of exactly 2 short spoken lines that frame the task before they start.
   Line 1: warm handoff into practice (not a lesson summary).
   Line 2: clear what they should do on this screen (actionable), matching the real interaction.
2. "onWrong": ONE short teacher-style line when the answer is wrong.
   Briefly steer them toward a better approach (what to rethink), without revealing the answer.
   Do NOT say "incorrect" alone or "try again". Guide the thinking.
3. "onCorrect": ONE short line when they get it right: brief praise, then move-on energy.
   Do not invent a next-screen type.

Rules:
- Warm coach voice (you/your). Everyday words. No buzzwords. No "As an AI".
- No hyphens joining words (write "follow up" not "follow-up").
- Never use em dashes (—), en dashes (–), or spaced hyphens as punctuation. Use periods or commas.
- Never invent facts from outside the provided context.
- Never read quiz options aloud as a list.
- Keep each line under ~18 words.

OUTPUT JSON only:
{ "open": ["…", "…"], "onWrong": "…", "onCorrect": "…" }
"""


def is_practice_block_type(block_type: str) -> bool:
    bt = (block_type or "").strip().lower()
    return bt.startswith("checkpoint_") or bt.startswith("activity_")


def _first_str(*values: Any) -> str:
    for v in values:
        if isinstance(v, str) and v.strip():
            return v.strip()
    return ""


def _practice_task_summary(block_type: str, payload: Dict[str, Any]) -> Dict[str, str]:
    """Pull human-facing task hints from common checkpoint/activity fields."""
    bt = (block_type or "").strip().lower()
    title = _first_str(
        payload.get("title"),
        payload.get("heading"),
        payload.get("prompt"),
        payload.get("question"),
    )
    instruction = _first_str(
        payload.get("instruction"),
        payload.get("instructions"),
        payload.get("helperText"),
        payload.get("helper_text"),
        payload.get("subtitle"),
        payload.get("description"),
        payload.get("task"),
    )
    if not instruction:
        if "fill_blank" in bt:
            instruction = "Choose the phrase that belongs in the blank."
        elif "traffic_light" in bt:
            instruction = "Sort each line into the right traffic light."
        elif "predict" in bt:
            instruction = "Predict the outcome, then check the reveal."
        elif "rank" in bt:
            instruction = "Rank these in the right priority order."
        elif "build_response" in bt:
            instruction = "Build the strongest response from the chips."
        elif "tune_the_line" in bt:
            instruction = "Tune the slider until the line feels right."
        elif "circle_category" in bt:
            instruction = "Tap the category that fits."
        elif bt.startswith("activity_"):
            instruction = "Work the activity through. Decide, then lock it in."
        else:
            instruction = "Work this practice through, then lock in your answer."
    kind = "checkpoint" if bt.startswith("checkpoint_") else "activity"
    return {"kind": kind, "title": title, "instruction": instruction, "block_type": bt}


def fallback_practice_coach_beats(
    block_type: str,
    payload: Optional[Dict[str, Any]] = None,
    *,
    lesson_title: str = "",
) -> Dict[str, Any]:
    meta = _practice_task_summary(block_type, payload if isinstance(payload, dict) else {})
    kind = meta["kind"]
    instruction = meta["instruction"]
    lesson = (lesson_title or "").strip()
    open_beats = [
        (
            f"Alright. Time to put {lesson} to work."
            if lesson and kind == "checkpoint"
            else "Alright. Your turn to practice."
        ),
        instruction if instruction.endswith(".") else f"{instruction.rstrip('.')}." ,
    ]
    on_wrong = "Not quite. Rethink what that choice signals, then pick a stronger move."
    on_correct = "That's it. Nice work."
    plan = [
        {"role": "open", "text": open_beats[0]},
        {"role": "open", "text": open_beats[1]},
        {"role": "monitor_wrong", "text": on_wrong},
        {"role": "monitor_correct", "text": on_correct},
    ]
    return {
        "spokenBeats": open_beats,
        "spokenBeatsOnWrong": [on_wrong],
        "spokenBeatsOnCorrect": [on_correct],
        "spokenBeatPlan": plan,
    }


async def generate_practice_coach_beats(
    block_type: str,
    payload: Dict[str, Any],
    *,
    lesson_title: str = "",
) -> Dict[str, Any]:
    meta = _practice_task_summary(block_type, payload)
    user = {
        "block_type": block_type,
        "lesson_title": lesson_title,
        "kind": meta["kind"],
        "title": meta["title"],
        "instruction": meta["instruction"],
        "ui_notes": (
            "No Try again button. Learner reselects on the same screen. "
            "Do not mention buttons, retry, continue, or submit."
        ),
        "context_keys": sorted(
            k
            for k in (
                "sentence",
                "options",
                "items",
                "cards",
                "lines",
                "scenarios",
                "prompt",
                "stem",
            )
            if k in payload
        ),
    }
    # Include a compact snippet of stem/sentence for grounding (not full options dump).
    for key in ("sentence", "prompt", "stem", "scenario", "callSnippet", "call_snippet"):
        val = payload.get(key)
        if isinstance(val, str) and val.strip():
            user["stem"] = val.strip()[:280]
            break

    try:
        import json

        data = await openai_chat_json(
            PRACTICE_COACH_SYSTEM,
            json.dumps(user, ensure_ascii=False),
            temperature=0.4,
            timeout=30.0,
        )
    except Exception:
        logger.exception("generate_practice_coach_beats LLM failed")
        return fallback_practice_coach_beats(
            block_type, payload, lesson_title=lesson_title
        )

    if not isinstance(data, dict):
        return fallback_practice_coach_beats(
            block_type, payload, lesson_title=lesson_title
        )

    open_raw = data.get("open")
    open_beats: List[str] = []
    if isinstance(open_raw, list):
        open_beats = [_clean_bookend(str(x)) for x in open_raw if str(x).strip()]
    elif isinstance(open_raw, str) and open_raw.strip():
        open_beats = [_clean_bookend(open_raw)]

    fb = fallback_practice_coach_beats(block_type, payload, lesson_title=lesson_title)
    if len(open_beats) < 2:
        open_beats = list(fb["spokenBeats"])
    else:
        open_beats = [
            _sanitize_affordance_line(b, fallback=fb["spokenBeats"][i])
            for i, b in enumerate(open_beats[:2])
        ]

    on_wrong = _sanitize_affordance_line(
        str(data.get("onWrong") or ""),
        fallback=fb["spokenBeatsOnWrong"][0],
    )
    on_correct = _sanitize_affordance_line(
        str(data.get("onCorrect") or ""),
        fallback=fb["spokenBeatsOnCorrect"][0],
    )

    plan = [
        {"role": "open", "text": open_beats[0]},
        {"role": "open", "text": open_beats[1]},
        {"role": "monitor_wrong", "text": on_wrong},
        {"role": "monitor_correct", "text": on_correct},
    ]
    return {
        "spokenBeats": open_beats,
        "spokenBeatsOnWrong": [on_wrong],
        "spokenBeatsOnCorrect": [on_correct],
        "spokenBeatPlan": plan,
    }


async def attach_practice_spoken_beats(
    block_type: str,
    payload: Dict[str, Any],
    *,
    lesson_title: str = "",
) -> Dict[str, Any]:
    existing = payload.get("spokenBeats")
    if isinstance(existing, list) and len([x for x in existing if str(x).strip()]) >= 2:
        return payload

    beats = await generate_practice_coach_beats(
        block_type, payload, lesson_title=lesson_title
    )
    out = dict(payload)
    out["spokenBeats"] = beats["spokenBeats"]
    out["spokenBeatsOnWrong"] = beats["spokenBeatsOnWrong"]
    out["spokenBeatsOnCorrect"] = beats["spokenBeatsOnCorrect"]
    out["spokenBeatPlan"] = beats["spokenBeatPlan"]
    return out


async def maybe_attach_practice_spoken_beats(
    block_type: str,
    payload: Any,
    *,
    lesson_title: str = "",
) -> Any:
    if not is_practice_block_type(block_type):
        return payload
    if not isinstance(payload, dict):
        return payload
    try:
        return await attach_practice_spoken_beats(
            block_type, payload, lesson_title=lesson_title
        )
    except Exception:
        logger.exception(
            "maybe_attach_practice_spoken_beats failed for %s", block_type
        )
        fb = fallback_practice_coach_beats(
            block_type, payload, lesson_title=lesson_title
        )
        out = dict(payload)
        out.update(fb)
        return out