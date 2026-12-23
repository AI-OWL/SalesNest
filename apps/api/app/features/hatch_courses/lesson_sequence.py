"""
Structured lesson sequence: context → core_knowledge → why_it_matters →
guided_practice → open_practice → check.

One ``lesson_sequence`` Hatch block row per lesson. The six steps live in
``content.steps`` (ordered) so module flow, completion, and publish gates keep
working on one row per lesson, and ``lesson_key`` / ``lesson_title`` columns
identify the lesson.

Pure helpers only (no LLM, no DB): plan normalization, step briefs, validation,
deterministic fallbacks, humanization, and server-side grading of choice steps.
LLM generation lives in ``lesson_sequence_generator.py``.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

LESSON_SEQUENCE_BLOCK = "lesson_sequence"
LESSON_SEQUENCE_VERSION = 1

LESSON_STEP_ORDER: Tuple[str, ...] = (
    "context",
    "core_knowledge",
    "why_it_matters",
    "guided_practice",
    "open_practice",
    "check",
)
TEACHING_STEP_TYPES = frozenset({"context", "core_knowledge", "why_it_matters"})
PRACTICE_STEP_TYPES = frozenset({"guided_practice", "open_practice", "check"})

GUIDED_FORMATS: Tuple[str, ...] = ("best_response", "diagnose", "next_step")
OPEN_FORMATS: Tuple[str, ...] = ("scenario_response", "free_response", "roleplay")
CHECK_KINDS: Tuple[str, ...] = ("mcq", "true_false", "ranking")

LESSON_PLANS_META_KEY = "lesson_plans"
# Admin course material (paste / upload / RAG) for modules without their own source_document.
COURSE_SOURCE_EXCERPT_META_KEY = "course_source_excerpt"

MIN_KEY_POINTS = 2
MAX_KEY_POINTS = 5
CORE_MIN_WORDS = 70
CORE_MIN_SECTIONS = 2
CORE_MIN_FACTS = 3
CORE_MIN_ANCHORS = 4
CONTEXT_MIN_WORDS = 30
WHY_MIN_SENTENCES = 2
WHY_MAX_SENTENCES = 4
OPEN_MIN_CRITERIA = 2
CHECK_MIN_QUESTIONS = 2
CHECK_MAX_QUESTIONS = 4
# Below this much Company Information we cannot demand DNA-term overlap.
_MIN_CONTEXT_CHARS_FOR_ANCHORS = 300

_STOPWORDS = frozenset(
    """
    a about above after again against all also always am an and any are as at be because
    been before being below between both but by can could did do does doing down during each
    even every few for from further get gets got had has have having he her here hers him his
    how however i if in into is it its itself just know like make makes many may me more most
    much must my need needs never new no nor not now of off often on once one only or other
    our out over own same she should so some such than that the their them then there these
    they this those through to too under until up upon us use used using very was way we
    well were what when where which while who whom why will with without would you your
    yours really thing things something someone want wants able sure ensure across within
    """.split()
)

# Words every sales/business lesson uses — they never prove company specificity.
_DOMAIN_GENERIC = frozenset(
    """
    sales sale sell selling seller sellers rep reps team teams customer customers client
    clients buyer buyers prospect prospects company companies business businesses product
    products service services solution solutions value process call calls meeting meetings
    deal deals market time help helps important impact goal goals result results work works
    working people person conversation conversations question questions answer answers
    information example examples lesson lessons learn learning training practice understand
    understanding skill skills approach strategy strategies success successful key point
    points explain explains clear clearly specific simple step steps next first second
    third right wrong good better best great need needs problem problems issue issues
    """.split()
)

_GENERIC_PHRASES: Tuple[str, ...] = (
    "in today's",
    "fast-paced",
    "fast paced",
    "it is important to",
    "it's important to",
    "best practices",
    "at the end of the day",
    "game changer",
    "game-changer",
    "synergy",
    "take it to the next level",
    "drive success",
    "plays a crucial role",
    "plays a key role",
    "key to success",
    "cutting-edge",
    "world-class",
    "unlock your potential",
    "a variety of",
    "in conclusion",
    "needless to say",
    "ever-changing",
    "ever-evolving",
)
_GENERIC_PHRASE_LIMIT = 2

_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9'&.+-]*[A-Za-z0-9]|[A-Za-z]")
_DIGIT_RE = re.compile(r"\d")
_SENTENCE_RE = re.compile(r"[^.!?]+[.!?]+|[^.!?]+$")
_NON_ALNUM = re.compile(r"[^a-z0-9]+")
_SLUG_RE = re.compile(r"[^a-z0-9]+")

# Machine keys — never humanized (ids, enums, grounding quotes).
_MACHINE_KEYS = frozenset(
    {
        "id",
        "type",
        "kind",
        "format",
        "lessonKey",
        "keyPointId",
        "version",
        "source",
        "correct",
        "correctIndex",
        "grounded",
        "quality",
        "assetId",
        "images",
        "image",
        "model",
        "sourceUrl",
        "sourceName",
        "imageUrl",
    }
)


# ---------------------------------------------------------------------------
# Small text helpers
# ---------------------------------------------------------------------------


def _str(value: Any) -> str:
    return str(value or "").strip()


def _as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def _as_dict(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def word_count(text: str) -> int:
    return len(_WORD_RE.findall(text or ""))


def sentence_count(text: str) -> int:
    return len([s for s in _SENTENCE_RE.findall(text or "") if word_count(s) >= 2])


def _normalize_for_match(text: str) -> str:
    return _NON_ALNUM.sub(" ", (text or "").lower()).strip()


def content_terms(text: str) -> set[str]:
    """Lowercase content words (len ≥ 4, not stopwords)."""
    out: set[str] = set()
    for raw in _WORD_RE.findall(text or ""):
        w = raw.lower().strip(".'")
        if len(w) >= 4 and w not in _STOPWORDS:
            out.add(w)
    return out


def specificity_anchors(text: str, context: str) -> set[str]:
    """Terms in ``text`` that also appear in Company Information and are not generic sales words."""
    ctx_terms = content_terms(context)
    return {t for t in content_terms(text) if t in ctx_terms and t not in _DOMAIN_GENERIC}


def generic_phrase_hits(text: str) -> int:
    low = (text or "").lower()
    return sum(1 for p in _GENERIC_PHRASES if p in low)


def quote_is_grounded(quote: str, context: str) -> bool:
    """True when ``quote`` is (nearly) verbatim from ``context``."""
    q = _normalize_for_match(quote)
    if len(q) < 12:
        return False
    ctx = _normalize_for_match(context)
    if not ctx:
        return False
    if q in ctx:
        return True
    terms = content_terms(quote)
    if len(terms) < 3:
        return False
    ctx_terms = content_terms(context)
    return len(terms & ctx_terms) / len(terms) >= 0.8


def lesson_key_for(title: str, index: int) -> str:
    slug = _SLUG_RE.sub("-", (title or "").lower()).strip("-")[:40].strip("-")
    return f"l{index + 1}-{slug or 'lesson'}"


# ---------------------------------------------------------------------------
# Flow helpers
# ---------------------------------------------------------------------------


def is_lesson_sequence_block(block_type: Any) -> bool:
    return _str(block_type) == LESSON_SEQUENCE_BLOCK


def flow_uses_lesson_sequence(block_flow: Optional[Sequence[Any]]) -> bool:
    return any(is_lesson_sequence_block(bt) for bt in (block_flow or []))


def build_lesson_sequence_module_flow(num_lessons: int, *, max_lessons: int = 6) -> List[str]:
    """intro → lesson_sequence × n → knowledge_check → practice call → voice cert → complete."""
    n = max(1, min(max_lessons, int(num_lessons or 3)))
    return [
        "intro",
        *([LESSON_SEQUENCE_BLOCK] * n),
        "knowledge_check",
        "module_practice_call",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]


# ---------------------------------------------------------------------------
# Lesson plans (planning output + admin preview edits)
# ---------------------------------------------------------------------------


def _pick(value: Any, allowed: Sequence[str], default: str) -> str:
    v = _str(value).lower().replace(" ", "_").replace("-", "_")
    return v if v in allowed else default


def normalize_key_points(
    raw: Any,
    *,
    context: str = "",
    lesson_key: str = "lesson",
    max_points: int = MAX_KEY_POINTS,
) -> List[Dict[str, Any]]:
    """Coerce LLM/admin key points to ``{id, text, source, grounded}``; dedupe and cap."""
    out: List[Dict[str, Any]] = []
    seen: set[str] = set()
    for item in _as_list(raw):
        if isinstance(item, str):
            text, source = item, ""
        elif isinstance(item, dict):
            text = _str(item.get("text") or item.get("point") or item.get("key_point"))
            source = _str(item.get("source") or item.get("source_quote") or item.get("quote"))
        else:
            continue
        text = " ".join(text.split())[:280]
        if len(text) < 4:
            continue
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        source = " ".join(source.split())[:400]
        out.append(
            {
                "id": f"{lesson_key}-kp{len(out) + 1}",
                "text": text,
                "source": source,
                "grounded": bool(source) and quote_is_grounded(source, context),
            }
        )
        if len(out) >= max_points:
            break
    return out


def normalize_lesson_plan(
    raw: Any,
    *,
    title: str,
    index: int,
    context: str = "",
    fallback_key_points: Optional[Sequence[str]] = None,
) -> Dict[str, Any]:
    """Normalize one lesson plan dict (snake_case, stored in module_metadata.lesson_plans)."""
    row = _as_dict(raw)
    lesson_title = _str(row.get("title")) or _str(title) or f"Lesson {index + 1}"
    lesson_key = _str(row.get("lesson_key")) or lesson_key_for(lesson_title, index)
    key_points = normalize_key_points(row.get("key_points"), context=context, lesson_key=lesson_key)
    if len(key_points) < MIN_KEY_POINTS and fallback_key_points:
        extra = [{"text": t} for t in fallback_key_points if _str(t)]
        key_points = normalize_key_points(
            [*key_points, *extra], context=context, lesson_key=lesson_key
        )
    kinds = [k for k in (_pick(k, CHECK_KINDS, "") for k in _as_list(row.get("check_kinds"))) if k]
    return {
        "title": lesson_title[:200],
        "lesson_key": lesson_key[:120],
        "situation": " ".join(_str(row.get("situation")).split())[:900],
        "key_points": key_points,
        "guided_format": _pick(row.get("guided_format"), GUIDED_FORMATS, GUIDED_FORMATS[0]),
        "open_format": _pick(row.get("open_format"), OPEN_FORMATS, OPEN_FORMATS[0]),
        "check_kinds": list(dict.fromkeys(kinds)) or ["mcq", "true_false"],
        "admin_approved": bool(row.get("admin_approved")),
    }


def lesson_plan_is_usable(plan: Dict[str, Any]) -> bool:
    return bool(_str(plan.get("title"))) and len(_as_list(plan.get("key_points"))) >= MIN_KEY_POINTS


def lesson_step_briefs(plan: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Six per-step briefs (``block_type``, ``topic``, ``key_points``) in the required order."""
    title = _str(plan.get("title")) or "This lesson"
    situation = _str(plan.get("situation"))
    kps = [_str(kp.get("text")) for kp in _as_list(plan.get("key_points")) if _str(kp.get("text"))]
    topics = {
        "context": situation or f"A realistic situation where {title} decides the outcome",
        "core_knowledge": f"{title}: the facts and rules a rep must know",
        "why_it_matters": f"Why {title} changes outcomes for the buyer and the business",
        "guided_practice": (
            f"Guided {plan.get('guided_format', 'best_response').replace('_', ' ')} on {title}"
        ),
        "open_practice": f"Apply {title} independently ({plan.get('open_format', 'scenario_response').replace('_', ' ')})",
        "check": f"Mastery check on {title}",
    }
    return [
        {"block_type": step, "topic": topics[step], "key_points": list(kps)}
        for step in LESSON_STEP_ORDER
    ]


def lesson_sequence_brief(plan: Dict[str, Any]) -> Dict[str, Any]:
    """Planner brief for one ``lesson_sequence`` slot (carries the full plan)."""
    return {
        "block_type": LESSON_SEQUENCE_BLOCK,
        "topic": _str(plan.get("title")),
        "key_points": [_str(kp.get("text")) for kp in _as_list(plan.get("key_points"))],
        "lesson_plan": plan,
        "step_briefs": lesson_step_briefs(plan),
    }


def lesson_plan_from_payload(content: Any, *, index: int = 0) -> Optional[Dict[str, Any]]:
    """Rebuild a plan from an existing lesson_sequence payload (single-block regenerate)."""
    c = _as_dict(content)
    if not c:
        return None
    steps = {(_str(s.get("type"))): s for s in _as_list(c.get("steps")) if isinstance(s, dict)}
    guided = _as_dict(steps.get("guided_practice"))
    open_step = _as_dict(steps.get("open_practice"))
    check = _as_dict(steps.get("check"))
    return normalize_lesson_plan(
        {
            "title": c.get("title"),
            "lesson_key": c.get("lessonKey"),
            "situation": _as_dict(steps.get("context")).get("scenario"),
            "key_points": c.get("keyPoints"),
            "guided_format": guided.get("format"),
            "open_format": open_step.get("format"),
            "check_kinds": [
                q.get("kind") for q in _as_list(check.get("questions")) if isinstance(q, dict)
            ],
        },
        title=_str(c.get("title")),
        index=index,
    )


def key_point_ids(plan_or_payload: Dict[str, Any]) -> List[str]:
    rows = plan_or_payload.get("key_points") or plan_or_payload.get("keyPoints") or []
    return [
        _str(kp.get("id")) for kp in _as_list(rows) if isinstance(kp, dict) and _str(kp.get("id"))
    ]


# ---------------------------------------------------------------------------
# Step normalization + validation
# ---------------------------------------------------------------------------


def _norm_kp_id(value: Any, valid_ids: Sequence[str]) -> str:
    v = _str(value)
    if v in valid_ids:
        return v
    return valid_ids[0] if valid_ids else ""


def normalize_step(
    step_type: str,
    raw: Any,
    *,
    lesson_key: str,
    key_point_ids_: Sequence[str] = (),
) -> Dict[str, Any]:
    """Coerce one LLM step dict into the stored shape (stable ids, enums, types)."""
    r = _as_dict(raw)
    sid = f"{lesson_key}-{step_type}"
    base: Dict[str, Any] = {"id": sid, "type": step_type, "title": _str(r.get("title"))[:160]}
    if step_type == "context":
        base.update(
            {
                "scenario": _str(r.get("scenario") or r.get("body")),
                "role": _str(r.get("role")),
                "stakes": _str(r.get("stakes")),
                "question": _str(r.get("question")),
            }
        )
    elif step_type == "core_knowledge":
        sections = []
        for i, s in enumerate(_as_list(r.get("sections"))):
            s = _as_dict(s)
            heading, body = _str(s.get("heading") or s.get("title")), _str(
                s.get("body") or s.get("text")
            )
            if body:
                sections.append(
                    {
                        "id": f"{sid}-s{i + 1}",
                        "heading": heading,
                        "body": body,
                        "keyPointId": _norm_kp_id(
                            s.get("keyPointId") or s.get("key_point_id"), key_point_ids_
                        ),
                    }
                )
        facts = []
        for i, f in enumerate(_as_list(r.get("keyFacts") or r.get("key_facts"))):
            if isinstance(f, str):
                f = {"fact": f}
            f = _as_dict(f)
            fact = _str(f.get("fact") or f.get("text"))
            if fact:
                facts.append(
                    {
                        "id": f"{sid}-f{i + 1}",
                        "fact": fact,
                        "source": _str(f.get("source") or f.get("source_quote")),
                        "keyPointId": _norm_kp_id(
                            f.get("keyPointId") or f.get("key_point_id"), key_point_ids_
                        ),
                    }
                )
        base.update({"summary": _str(r.get("summary")), "sections": sections, "keyFacts": facts})
    elif step_type == "why_it_matters":
        base.update({"body": _str(r.get("body") or r.get("text"))})
    elif step_type == "guided_practice":
        choices = []
        for i, c in enumerate(_as_list(r.get("choices"))):
            c = _as_dict(c)
            text = _str(c.get("text"))
            if text:
                choices.append(
                    {
                        "id": f"{sid}-c{i + 1}",
                        "text": text,
                        "correct": c.get("correct") is True,
                        "feedback": _str(c.get("feedback") or c.get("why")),
                    }
                )
        base.update(
            {
                "format": _pick(r.get("format"), GUIDED_FORMATS, GUIDED_FORMATS[0]),
                "scenario": _str(r.get("scenario")),
                "prompt": _str(r.get("prompt") or r.get("question")),
                "hint": _str(r.get("hint")),
                "choices": choices,
                "explanation": _str(r.get("explanation")),
                "keyPointId": _norm_kp_id(
                    r.get("keyPointId") or r.get("key_point_id"), key_point_ids_
                ),
            }
        )
    elif step_type == "open_practice":
        criteria = [
            _str(c) for c in _as_list(r.get("criteria") or r.get("expected_criteria")) if _str(c)
        ]
        base.update(
            {
                "format": _pick(r.get("format"), OPEN_FORMATS, OPEN_FORMATS[0]),
                "scenario": _str(r.get("scenario")),
                "prompt": _str(r.get("prompt")),
                "criteria": criteria[:5],
                "exemplar": _str(r.get("exemplar") or r.get("model_answer")),
                "keyPointId": _norm_kp_id(
                    r.get("keyPointId") or r.get("key_point_id"), key_point_ids_
                ),
            }
        )
    elif step_type == "check":
        questions = []
        for i, q in enumerate(_as_list(r.get("questions"))[:CHECK_MAX_QUESTIONS]):
            q = _as_dict(q)
            kind = _pick(q.get("kind"), CHECK_KINDS, "mcq")
            row: Dict[str, Any] = {
                "id": f"{sid}-q{i + 1}",
                "kind": kind,
                "prompt": _str(q.get("prompt") or q.get("question") or q.get("statement")),
                "explanation": _str(q.get("explanation")),
                "keyPointId": _norm_kp_id(
                    q.get("keyPointId") or q.get("key_point_id"), key_point_ids_
                ),
            }
            if kind == "mcq":
                row["options"] = [_str(o) for o in _as_list(q.get("options")) if _str(o)][:4]
                try:
                    row["correctIndex"] = int(q.get("correctIndex", q.get("correct_index")))
                except (TypeError, ValueError):
                    row["correctIndex"] = -1
            elif kind == "true_false":
                c = q.get("correct")
                if isinstance(c, str):
                    c = c.strip().lower() in ("true", "yes", "1")
                row["correct"] = bool(c) if isinstance(c, (bool, int)) else None
            else:
                row["items"] = [_str(o) for o in _as_list(q.get("items")) if _str(o)][:5]
            questions.append(row)
        base.update({"questions": questions})
    return base


def step_issues(step_type: str, step: Dict[str, Any], *, context: str = "") -> List[str]:
    """Human-readable problems with one step. Empty list = valid. Used as retry hints."""
    s = _as_dict(step)
    issues: List[str] = []
    if step_type == "context":
        if word_count(_str(s.get("scenario"))) < CONTEXT_MIN_WORDS:
            issues.append(
                f"context.scenario must be a concrete situation of at least {CONTEXT_MIN_WORDS} words "
                "(who, where, what just happened, what is at stake)."
            )
        if not _str(s.get("title")):
            issues.append("context.title is required.")
    elif step_type == "core_knowledge":
        issues.extend(core_knowledge_issues(s, context=context))
    elif step_type == "why_it_matters":
        body = _str(s.get("body"))
        n = sentence_count(body)
        if n < WHY_MIN_SENTENCES or n > WHY_MAX_SENTENCES + 1 or word_count(body) < 20:
            issues.append(
                f"why_it_matters.body must be {WHY_MIN_SENTENCES}–{WHY_MAX_SENTENCES} sentences on "
                "concrete impact (buyer, revenue, risk)."
            )
    elif step_type == "guided_practice":
        choices = _as_list(s.get("choices"))
        if not _str(s.get("prompt")):
            issues.append("guided_practice.prompt is required.")
        if not 3 <= len(choices) <= 4:
            issues.append("guided_practice.choices must have 3 or 4 options.")
        if sum(1 for c in choices if _as_dict(c).get("correct") is True) != 1:
            issues.append("guided_practice must have exactly one correct choice.")
        if any(not _str(_as_dict(c).get("feedback")) for c in choices):
            issues.append("every guided_practice choice needs feedback explaining why.")
        if not _str(s.get("hint")):
            issues.append("guided_practice.hint is required.")
        if not _str(s.get("explanation")):
            issues.append("guided_practice.explanation is required.")
    elif step_type == "open_practice":
        if not _str(s.get("prompt")):
            issues.append("open_practice.prompt is required.")
        if len(_as_list(s.get("criteria"))) < OPEN_MIN_CRITERIA:
            issues.append(
                f"open_practice.criteria needs at least {OPEN_MIN_CRITERIA} observable criteria."
            )
        if word_count(_str(s.get("exemplar"))) < 15:
            issues.append("open_practice.exemplar must be a full model answer (15+ words).")
    elif step_type == "check":
        questions = _as_list(s.get("questions"))
        if not CHECK_MIN_QUESTIONS <= len(questions) <= CHECK_MAX_QUESTIONS:
            issues.append(
                f"check.questions must have {CHECK_MIN_QUESTIONS}–{CHECK_MAX_QUESTIONS} items."
            )
        for q in questions:
            issues.extend(_check_question_issues(_as_dict(q)))
    return issues


def _check_question_issues(q: Dict[str, Any]) -> List[str]:
    qid = _str(q.get("id")) or "question"
    out: List[str] = []
    if not _str(q.get("prompt")):
        out.append(f"{qid}: prompt is required.")
    if not _str(q.get("explanation")):
        out.append(f"{qid}: explanation is required.")
    kind = _str(q.get("kind"))
    if kind == "mcq":
        opts = _as_list(q.get("options"))
        idx = q.get("correctIndex")
        if not 3 <= len(opts) <= 4 or not isinstance(idx, int) or not 0 <= idx < len(opts):
            out.append(f"{qid}: mcq needs 3–4 options and a valid correctIndex.")
    elif kind == "true_false":
        if not isinstance(q.get("correct"), bool):
            out.append(f"{qid}: true_false needs boolean correct.")
    elif kind == "ranking":
        items = _as_list(q.get("items"))
        if not 3 <= len(items) <= 5 or len(set(items)) != len(items):
            out.append(f"{qid}: ranking needs 3–5 distinct items in correct order.")
    else:
        out.append(f"{qid}: kind must be mcq, true_false, or ranking.")
    return out


def core_knowledge_text(step: Dict[str, Any]) -> str:
    s = _as_dict(step)
    parts = [_str(s.get("summary"))]
    for sec in _as_list(s.get("sections")):
        sec = _as_dict(sec)
        parts.extend([_str(sec.get("heading")), _str(sec.get("body"))])
    parts.extend(_str(_as_dict(f).get("fact")) for f in _as_list(s.get("keyFacts")))
    return " ".join(p for p in parts if p)


def core_knowledge_issues(step: Dict[str, Any], *, context: str = "") -> List[str]:
    """Reject thin, generic, or unspecific teaching."""
    s = _as_dict(step)
    issues: List[str] = []
    sections = [sec for sec in _as_list(s.get("sections")) if _str(_as_dict(sec).get("body"))]
    facts = [f for f in _as_list(s.get("keyFacts")) if _str(_as_dict(f).get("fact"))]
    text = core_knowledge_text(s)
    words = word_count(text)
    if not _str(s.get("summary")):
        issues.append("core_knowledge.summary is required (1–2 sentences).")
    if len(sections) < CORE_MIN_SECTIONS:
        issues.append(f"core_knowledge needs at least {CORE_MIN_SECTIONS} sections with body text.")
    if len(facts) < CORE_MIN_FACTS:
        issues.append(f"core_knowledge needs at least {CORE_MIN_FACTS} keyFacts.")
    if words < CORE_MIN_WORDS:
        issues.append(
            f"core_knowledge is too thin ({words} words). Teach {CORE_MIN_WORDS}–260 words of specifics."
        )
    if generic_phrase_hits(text) > _GENERIC_PHRASE_LIMIT:
        issues.append(
            "core_knowledge reads as generic filler. Remove clichés; state concrete facts."
        )
    if len(context or "") >= _MIN_CONTEXT_CHARS_FOR_ANCHORS:
        anchors = specificity_anchors(text, context)
        if len(anchors) < CORE_MIN_ANCHORS and not _DIGIT_RE.search(text):
            issues.append(
                "core_knowledge lacks company specifics. Use exact product names, terms, numbers, "
                "policies, or buyer details from COMPANY INFORMATION."
            )
        anchored_facts = sum(
            1
            for f in facts
            if specificity_anchors(_str(_as_dict(f).get("fact")), context)
            or _DIGIT_RE.search(_str(_as_dict(f).get("fact")))
        )
        if facts and anchored_facts < min(2, len(facts)):
            issues.append(
                "core_knowledge.keyFacts must quote or closely restate COMPANY INFORMATION "
                "(names, numbers, rules), not general advice."
            )
    return issues


def _practice_text(step: Dict[str, Any]) -> str:
    s = _as_dict(step)
    parts = [_str(s.get(k)) for k in ("scenario", "prompt", "explanation", "exemplar", "hint")]
    parts += [_str(_as_dict(c).get("text")) for c in _as_list(s.get("choices"))]
    parts += [_str(c) for c in _as_list(s.get("criteria"))]
    for q in _as_list(s.get("questions")):
        q = _as_dict(q)
        parts += [_str(q.get("prompt")), _str(q.get("explanation"))]
        parts += [_str(o) for o in _as_list(q.get("options")) + _as_list(q.get("items"))]
    return " ".join(p for p in parts if p)


def practice_alignment_issues(step_type: str, step: Dict[str, Any], core_text: str) -> List[str]:
    """Practice must apply what core_knowledge taught, not a new topic."""
    if step_type not in PRACTICE_STEP_TYPES or word_count(core_text) < 40:
        return []
    shared = (content_terms(_practice_text(step)) & content_terms(core_text)) - _DOMAIN_GENERIC
    if len(shared) < 2:
        return [
            f"{step_type} does not use the facts from core_knowledge. Reuse its specific names, "
            "numbers, and rules in the scenario, options, and explanation."
        ]
    return []


def lesson_steps_issues(
    steps: Dict[str, Dict[str, Any]], *, context: str = ""
) -> Dict[str, List[str]]:
    """Issues per step type (only failing types are present)."""
    out: Dict[str, List[str]] = {}
    core_text = core_knowledge_text(steps.get("core_knowledge") or {})
    for st in LESSON_STEP_ORDER:
        step = steps.get(st) or {}
        problems = step_issues(st, step, context=context)
        problems += practice_alignment_issues(st, step, core_text)
        if problems:
            out[st] = problems
    return out


def validate_lesson_sequence_payload(content: Any) -> Tuple[bool, str]:
    """Structural gate for completion/publish: six ordered steps with required practice fields."""
    c = _as_dict(content)
    if not c:
        return False, "lesson_sequence content missing"
    steps = _as_list(c.get("steps"))
    types = [_str(_as_dict(s).get("type")) for s in steps]
    if tuple(types) != LESSON_STEP_ORDER:
        return False, f"lesson_sequence steps out of order: {types}"
    for s in steps:
        st = _str(s.get("type"))
        # Teaching density is enforced at generation; here only required fields.
        problems = (
            step_issues(st, s)
            if st in PRACTICE_STEP_TYPES
            else (
                []
                if _str(s.get("scenario") or s.get("body") or s.get("summary"))
                else [f"{st} empty"]
            )
        )
        if problems:
            return False, f"{st}: {problems[0]}"
    return True, ""


# ---------------------------------------------------------------------------
# Deterministic fallbacks (extraction from plan key points)
# ---------------------------------------------------------------------------


def fallback_step(step_type: str, plan: Dict[str, Any]) -> Dict[str, Any]:
    """Grounded, valid-but-plain step built from plan key points. Flagged in ``quality``."""
    title = _str(plan.get("title")) or "This lesson"
    lesson_key = _str(plan.get("lesson_key")) or lesson_key_for(title, 0)
    kps = [kp for kp in _as_list(plan.get("key_points")) if _str(_as_dict(kp).get("text"))]
    ids = [_str(kp.get("id")) for kp in kps]
    texts = [_str(kp.get("text")) for kp in kps] or [title]
    first_id = ids[0] if ids else ""
    raw: Dict[str, Any]
    if step_type == "context":
        stakes = (
            f"The person in front of you expects you to know this cold: {texts[0].rstrip('.')}. "
            "Getting it wrong costs trust, time, and possibly the deal."
        )
        situation = _str(plan.get("situation")) or (
            f"You are about to handle a real situation where {title.lower()} decides the outcome."
        )
        if word_count(situation) < CONTEXT_MIN_WORDS:
            situation = f"{situation.rstrip('.')}. {stakes}"
        raw = {
            "title": title,
            "scenario": situation,
            "question": f"What do you need to know about {title}?",
        }
    elif step_type == "core_knowledge":
        sections = []
        for kp in kps:
            body = _str(kp.get("text"))
            src = _str(kp.get("source"))
            if src and src.lower() not in body.lower():
                body = f"{body}. From Company Information: \u201c{src}\u201d"
            sections.append(
                {"heading": _str(kp.get("text"))[:80], "body": body, "keyPointId": kp.get("id")}
            )
        facts = [
            {
                "fact": _str(kp.get("source")) or _str(kp.get("text")),
                "source": _str(kp.get("source")),
                "keyPointId": kp.get("id"),
            }
            for kp in kps
        ]
        raw = {
            "title": title,
            "summary": f"{title} comes down to {len(texts)} things: " + "; ".join(texts) + ".",
            "sections": sections,
            "keyFacts": facts,
        }
    elif step_type == "why_it_matters":
        first = texts[0].rstrip(".")
        raw = {
            "title": "Why it matters",
            "body": (
                f"Buyers notice when a rep is vague about {title.lower()}. "
                f"Knowing that {first[:1].lower() + first[1:]} keeps the conversation credible. "
                "Getting it wrong slows the deal and erodes trust."
            ),
        }
    elif step_type == "guided_practice":
        raw = {
            "format": plan.get("guided_format") or GUIDED_FORMATS[0],
            "title": "Guided practice",
            "prompt": f"Which statement is accurate for {title}?",
            "hint": "Pick the option that matches what you just learned, word for word if possible.",
            "choices": [
                {
                    "text": texts[0],
                    "correct": True,
                    "feedback": "Correct. This is exactly what the lesson taught.",
                },
                {
                    "text": "It depends, so improvise based on the buyer's mood.",
                    "correct": False,
                    "feedback": "Improvising here creates inconsistent answers.",
                },
                {
                    "text": "Skip it unless the buyer asks directly.",
                    "correct": False,
                    "feedback": "Waiting to be asked means the buyer fills the gap with guesses.",
                },
            ],
            "explanation": f"The lesson's rule: {texts[0]}.",
            "keyPointId": first_id,
        }
    elif step_type == "open_practice":
        raw = {
            "format": plan.get("open_format") or OPEN_FORMATS[0],
            "title": "Your turn",
            "scenario": _str(plan.get("situation")),
            "prompt": f"In your own words, explain {title.lower()} as you would to a buyer or colleague.",
            "criteria": (
                texts[:4]
                if len(texts) >= OPEN_MIN_CRITERIA
                else [*texts, "Uses plain, specific language"]
            ),
            "exemplar": " ".join(t.rstrip(".") + "." for t in texts),
            "keyPointId": first_id,
        }
    else:
        questions = []
        for i, kp in enumerate(kps[:CHECK_MAX_QUESTIONS] or [{"text": title, "id": ""}]):
            questions.append(
                {
                    "kind": "true_false",
                    "prompt": _str(kp.get("text")),
                    "correct": True,
                    "explanation": "This is one of the key points of the lesson.",
                    "keyPointId": kp.get("id"),
                }
            )
        while len(questions) < CHECK_MIN_QUESTIONS:
            questions.append(
                {
                    "kind": "true_false",
                    "prompt": f"It is fine to guess about {title.lower()} when unsure.",
                    "correct": False,
                    "explanation": "Guessing erodes trust. Use what the lesson taught or confirm first.",
                    "keyPointId": first_id,
                }
            )
        raw = {"title": "Check your understanding", "questions": questions}
    return normalize_step(step_type, raw, lesson_key=lesson_key, key_point_ids_=ids)


# ---------------------------------------------------------------------------
# Payload assembly / humanization / taught points
# ---------------------------------------------------------------------------


def assemble_lesson_payload(
    plan: Dict[str, Any],
    steps: Dict[str, Dict[str, Any]],
    *,
    quality: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Final stored content for one lesson_sequence block (camelCase for the player)."""
    title = _str(plan.get("title"))
    lesson_key = _str(plan.get("lesson_key")) or lesson_key_for(title, 0)
    ordered = [steps.get(st) or fallback_step(st, plan) for st in LESSON_STEP_ORDER]
    return {
        "version": LESSON_SEQUENCE_VERSION,
        "title": title,
        "lessonKey": lesson_key,
        "keyPoints": [
            {
                "id": _str(kp.get("id")),
                "text": _str(kp.get("text")),
                "source": _str(kp.get("source")),
                "grounded": bool(kp.get("grounded")),
            }
            for kp in _as_list(plan.get("key_points"))
        ],
        "steps": ordered,
        "quality": dict(quality or {}),
    }


def humanize_lesson_sequence_payload(payload: Any, humanize_text) -> Any:
    """Apply ``humanize_text`` to learner-facing strings only (ids/enums/quotes untouched)."""

    def walk(value: Any, key: str = "") -> Any:
        if key in _MACHINE_KEYS:
            return value
        if isinstance(value, str):
            return humanize_text(value) or ""
        if isinstance(value, list):
            return [walk(v, key) for v in value]
        if isinstance(value, dict):
            return {k: walk(v, k) for k, v in value.items()}
        return value

    return walk(payload)


def taught_points_from_lesson_sequence(content: Any, *, limit: int = 8) -> List[str]:
    """Key points + core facts for knowledge-check grounding (Prompt B)."""
    c = _as_dict(content)
    out: List[str] = []
    for kp in _as_list(c.get("keyPoints")):
        t = _str(_as_dict(kp).get("text"))
        if t:
            out.append(t)
    for s in _as_list(c.get("steps")):
        s = _as_dict(s)
        if _str(s.get("type")) != "core_knowledge":
            continue
        for f in _as_list(s.get("keyFacts")):
            t = _str(_as_dict(f).get("fact"))
            if t:
                out.append(t)
    seen: set[str] = set()
    deduped = []
    for t in out:
        if t.lower() not in seen:
            seen.add(t.lower())
            deduped.append(t)
    return deduped[:limit]


def lesson_summary_for_prompt(plan: Dict[str, Any]) -> str:
    kps = "; ".join(_str(kp.get("text")) for kp in _as_list(plan.get("key_points")))
    return f"- {_str(plan.get('title'))}: {kps}" if kps else f"- {_str(plan.get('title'))}"


# ---------------------------------------------------------------------------
# Server-side grading of choice steps (learner attempts)
# ---------------------------------------------------------------------------


def find_step(content: Any, step_id: str) -> Optional[Dict[str, Any]]:
    for s in _as_list(_as_dict(content).get("steps")):
        if isinstance(s, dict) and _str(s.get("id")) == _str(step_id):
            return s
    return None


def grade_choice_answer(
    step: Dict[str, Any],
    *,
    question_id: Optional[str],
    answer: Any,
) -> Dict[str, Any]:
    """Grade guided_practice / check answers from stored content (never trust the client).

    Returns ``{correct, explanation, key_point_id, question_id}``.
    Raises ``ValueError`` for unknown questions or malformed answers.
    """
    st = _str(step.get("type"))
    if st == "guided_practice":
        choice = next(
            (
                c
                for c in _as_list(step.get("choices"))
                if _str(_as_dict(c).get("id")) == _str(answer)
            ),
            None,
        )
        if choice is None:
            raise ValueError("Unknown choice")
        return {
            "correct": choice.get("correct") is True,
            "explanation": _str(choice.get("feedback")) or _str(step.get("explanation")),
            "key_point_id": _str(step.get("keyPointId")),
            "question_id": "",
            "choice_id": _str(choice.get("id")),
        }
    if st != "check":
        raise ValueError("Step is not gradable by choice")
    q = next(
        (
            q
            for q in _as_list(step.get("questions"))
            if _str(_as_dict(q).get("id")) == _str(question_id)
        ),
        None,
    )
    if q is None:
        raise ValueError("Unknown question")
    kind = _str(q.get("kind"))
    if kind == "mcq":
        if isinstance(answer, bool):
            raise ValueError("mcq answer must be an option index")
        try:
            correct = int(answer) == int(q.get("correctIndex"))
        except (TypeError, ValueError) as exc:
            raise ValueError("mcq answer must be an option index") from exc
    elif kind == "true_false":
        if not isinstance(answer, bool):
            raise ValueError("true_false answer must be a boolean")
        correct = answer is q.get("correct")
    elif kind == "ranking":
        if not isinstance(answer, list):
            raise ValueError("ranking answer must be a list of items")
        correct = [_str(a) for a in answer] == [_str(i) for i in _as_list(q.get("items"))]
    else:
        raise ValueError("Unsupported question kind")
    return {
        "correct": bool(correct),
        "explanation": _str(q.get("explanation")),
        "key_point_id": _str(q.get("keyPointId")),
        "question_id": _str(q.get("id")),
    }
