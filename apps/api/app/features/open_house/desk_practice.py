"""Practice Desk briefs become Training Hub scenarios.

The call, scoring, report card, and History row are the Training Hub's own. The desk only
tags the session with its chat id so the post-call analysis can be shown back in the chat.
"""

from __future__ import annotations

import hashlib
from typing import Any, Optional
from urllib.parse import quote
from uuid import UUID

from app.features.playground.schemas import PlaygroundConfirmedScenario
from app.features.provenance.grounding import protected_trait_problems

from .schemas import DeskPracticeBrief

_PERSONAS = (
    ("Jordan Ellis", "C", "male"),
    ("Priya Raman", "S", "female"),
    ("Marcus Lee", "D", "male"),
    ("Elena Ortiz", "I", "female"),
    ("Sam Carter", "C", "male"),
    ("Nina Brooks", "D", "female"),
)
_GENERIC_DOMAINS = {"", "auto", "general", "any field"}
DESK_SOURCE = "practice_desk"


class DeskPracticeError(Exception):
    def __init__(self, detail: str, status_code: int = 422):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def _clean(text: str, limit: int) -> str:
    value = " ".join((text or "").split())
    return value[:limit]


def _safe_lines(values: list[str], limit: int) -> list[str]:
    out = []
    for value in values:
        line = _clean(value, 240)
        if line and not protected_trait_problems(line):
            out.append(line)
    return out[:limit]


def _persona_for(seed: str) -> tuple[str, str, str]:
    digest = hashlib.sha256((seed or "desk").encode("utf-8")).digest()
    return _PERSONAS[digest[0] % len(_PERSONAS)]


def _objection_order(brief: DeskPracticeBrief) -> list[str]:
    questions = _safe_lines([item.question for item in brief.objections], 8)
    focus = _clean(brief.focus, 180)
    if focus and not protected_trait_problems(focus):
        questions = [focus, *[item for item in questions if item.lower() != focus.lower()]]
    return questions[:8]


def build_confirmed_scenario(
    brief: DeskPracticeBrief, call_direction: str = "outbound"
) -> PlaygroundConfirmedScenario:
    """Pure: turn the rep's brief into the Training Hub's reviewed-scenario shape."""
    title = _clean(brief.title, 160) or "Practice call"
    domain = _clean(brief.domain, 40)
    industry = None if domain.lower() in _GENERIC_DOMAINS else domain
    name, disc, gender = _persona_for(brief.chat_id or brief.turn_id or title)
    first = name.split()[0]
    objections = _objection_order(brief)
    facts = [
        f"- {_clean(f.label, 80)}: {_clean(f.value, 240)}"
        for f in brief.facts
        if f.label and f.value
    ][:20]
    pros = _safe_lines(brief.pros, 6)
    cons = _safe_lines(brief.cons, 6)
    overview = _clean(brief.overview, 900)
    focus = _clean(brief.focus, 180)

    fact_block = "\n".join(facts) or "- No verified facts beyond the rep's note."
    likes = "\n".join(f"- {item}" for item in pros) or "- Nothing specific yet."
    worries = (
        "\n".join(f"- {item}" for item in [*cons, *objections])
        or "- Whether this is worth your time."
    )
    raise_list = (
        "\n".join(f"{index}. {item}" for index, item in enumerate(objections, 1))
        or "1. Ask what makes this a good fit."
    )
    inbound = call_direction == "inbound"
    setup = (
        f"You called the rep because you are interested in {title}."
        if inbound
        else f"The rep is calling you. You showed interest in {title} but have not committed."
    )

    system_prompt = "\n\n".join(
        [
            f"You are {name}, a realistic prospect on a phone call about {title}"
            + (f" ({industry})." if industry else ".")
            + " The user is the sales rep. Stay in character as the customer the whole call. Never say you are an AI.",
            setup,
            f"What you already know:\n{overview or 'Only the basics.'}\n{fact_block}",
            f"What appeals to you:\n{likes}",
            f"What worries you:\n{worries}",
            "Raise these concerns naturally, one at a time, in this order. Do not list them all at once:\n"
            + raise_list,
            "How to behave: answer in one to three short sentences, the way people talk on the phone. "
            "Ask follow-up questions when an answer is vague. If the rep states a price, date, or spec that is not in "
            "what you know, ask where that number comes from. Warm up when the rep listens, asks good questions, and "
            "answers honestly, including saying when something is not verified. Agree to a clear next step, like a "
            "showing, a demo, or a follow-up call, only if the rep earns it. If the rep is pushy, become guarded.",
        ]
    )
    practice_prompt = (
        f"Call a prospect about {title}. Learn what they need, handle their concerns with sourced answers, "
        "and earn a clear next step."
    )
    if focus:
        practice_prompt += f" Drill this objection: {focus}"
    situation = "\n".join(
        part
        for part in [
            setup,
            overview,
            f"Main concern to handle: {focus}" if focus else "",
            "Concerns they may raise: " + "; ".join(objections[:5]) if objections else "",
        ]
        if part
    )
    scenario_title = f"{title}: {focus}" if focus else title
    return PlaygroundConfirmedScenario(
        title=(
            _clean(scenario_title, 200)
            if len(_clean(scenario_title, 200)) >= 2
            else "Practice call"
        ),
        description=overview[:4000] or None,
        persona_name=name,
        persona_disc_type=disc,  # type: ignore[arg-type]
        difficulty="medium",
        opening_line=(
            f"Hi, this is {first}." if not inbound else f"Hi, I'm calling about {title}."
        )[:2000],
        situation_brief=situation[:8000] or None,
        objection_patterns=objections[:12],
        practice_prompt=practice_prompt[:8000],
        system_prompt=system_prompt[:32000],
        background=("What they know:\n" + fact_block)[:8000],
        tone="Practical and curious. Polite, but needs good reasons before committing.",
        gender=gender,
        industry=industry,
        source=DESK_SOURCE,
    )


def desk_return_path(chat_id: str, session_id: str) -> str:
    query = f"scored={quote(session_id)}"
    if chat_id:
        query = f"chat={quote(chat_id)}&{query}"
    return f"/open-house?{query}"


def training_path(session_id: str, chat_id: str) -> str:
    return f"/training/{session_id}?mode=ai-practice&return_to={quote(desk_return_path(chat_id, session_id), safe='')}"


def results_path(session_id: str, chat_id: str) -> str:
    return f"/training/{session_id}/results?return_to={quote(desk_return_path(chat_id, session_id), safe='')}"


async def start_desk_practice(
    user_id: UUID,
    org_id: Optional[UUID],
    brief: DeskPracticeBrief,
    call_direction: str = "outbound",
    *,
    start_session: Any = None,
    merge_metadata: Any = None,
) -> dict:
    from app.features.playground.service import PlaygroundService
    from app.features.training.data import TrainingData

    confirmed = build_confirmed_scenario(brief, call_direction)
    starter = start_session or PlaygroundService().start_session
    try:
        started = await starter(
            user_id=user_id,
            org_id=org_id,
            confirmed_scenario=confirmed,
            call_direction=call_direction,
        )
    except ValueError as exc:
        raise DeskPracticeError(str(exc)) from exc
    merge = merge_metadata or TrainingData.merge_session_metadata
    merge(
        started.session_id,
        {
            "source": DESK_SOURCE,
            "desk_chat_id": brief.chat_id,
            "desk_turn_id": brief.turn_id,
            "desk_focus": _clean(brief.focus, 180),
        },
    )
    return {
        "session_id": started.session_id,
        "persona_name": started.persona_name,
        "training_path": training_path(started.session_id, brief.chat_id),
    }


async def save_desk_scenario(
    *,
    user_id: UUID,
    org_id: Optional[UUID],
    is_manager: bool,
    brief: DeskPracticeBrief,
    assignee_ids: list[UUID],
    service: Any = None,
) -> dict:
    """Reps save to their own hub; owners and admins can also assign teammates in the same click."""
    if org_id is None:
        raise DeskPracticeError("Scenarios need a team workspace.", 400)
    if assignee_ids and not is_manager:
        raise DeskPracticeError("Only owners and admins can assign scenarios to reps.", 403)
    from app.features.hatch_admin.assigned_scenarios import AssignedScenarioService

    targets = list(dict.fromkeys(assignee_ids)) if is_manager else [user_id]
    confirmed = build_confirmed_scenario(brief)
    svc = service or AssignedScenarioService()
    try:
        row = await svc.create_and_assign(org_id, user_id, confirmed, targets)
    except ValueError as exc:
        raise DeskPracticeError(str(exc)) from exc
    names = [a.full_name or a.email or "Teammate" for a in row.assignees]
    if assignee_ids and not row.assignees:
        raise DeskPracticeError("None of those teammates can be assigned practice.", 422)
    return {
        "scenario_id": str(row.id),
        "title": row.title,
        "assigned_count": len(row.assignees),
        "assignee_names": names[:20],
        "hub_path": f"/training?scenario={row.id}#training-hub-practice",
    }


def _as_list(value: Any, limit: int = 5) -> list[str]:
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        if isinstance(item, dict):
            item = (
                item.get("title")
                or item.get("text")
                or item.get("point")
                or item.get("detail")
                or ""
            )
        text = _clean(str(item), 240)
        if text:
            out.append(text)
    return out[:limit]


def summarize_result(session: Any, score: Any, card: Any, chat_id: str) -> dict:
    """Pure: the compact post-call card the desk shows in a chat."""
    sid = str(session.id)
    status = str(session.status or "in_progress")
    overall: Optional[int] = None
    if card is not None and card.overall_score is not None:
        overall = int(card.overall_score)
    elif score is not None and score.overall_score is not None:
        overall = int(round(float(score.overall_score)))
    if status == "completed":
        status = "ready" if overall is not None else "scoring"
    feedback = (score.feedback if score is not None else None) or {}
    strengths = _as_list(list(score.strengths or [])) if score is not None else []
    improvements = _as_list(list(score.improvements or [])) if score is not None else []
    if card is not None:
        strengths = strengths or _as_list(card.highlights_json)
        improvements = improvements or _as_list(card.priority_coaching_points_json)
    return {
        "session_id": sid,
        "status": status,
        "overall_score": overall,
        "grade": (card.overall_grade if card is not None else "") or "",
        "headline": (card.headline if card is not None else "") or "",
        "summary": _clean((card.summary_paragraph if card is not None else "") or "", 900),
        "strengths": strengths,
        "improvements": improvements,
        "next_steps": _as_list(feedback.get("next_steps") if isinstance(feedback, dict) else None),
        "duration_seconds": session.duration_seconds,
        "completed_at": session.completed_at,
        "results_path": results_path(sid, chat_id),
    }


def practice_result(user_id: UUID, session_id: UUID) -> dict:
    from app.database import get_db_session
    from app.models import SessionScore, TrainingSession
    from app.models.session_report_cards import SessionReportCard

    with get_db_session() as db:
        session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
        if session is None or str(session.user_id) != str(user_id):
            raise DeskPracticeError("Practice session not found.", 404)
        score = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
        card = (
            db.query(SessionReportCard).filter(SessionReportCard.session_id == session_id).first()
        )
        chat_id = str((session.session_metadata or {}).get("desk_chat_id") or "")
        return summarize_result(session, score, card, chat_id)
