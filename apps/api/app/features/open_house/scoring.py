"""Score what the agent did. A declined visitor is not a failed rep."""

from __future__ import annotations

from dataclasses import dataclass

from app.prompts.loader import render_prompt

from .catalog import DECLINE_ARCHETYPES, SCORING_DIMENSIONS

SCORING_ADDENDUM = (
    "For this scenario archetype, the visitor correctly declines further contact or has "
    "representation elsewhere. A high client_relationship score here means the agent "
    "respected that boundary without pushing. Do not penalize the agent for the visitor "
    "declining. Score only their behavior."
)

_RESPECT = (
    "already have an agent",
    "working with an agent",
    "won't follow up",
    "will not follow up",
    "no pressure",
    "i won't contact",
    "won't reach out",
    "will not reach out",
    "no need to share",
    "you don't have to share",
    "that's completely fine",
    "i understand",
    "i'll leave it there",
    "not a fit",
    "isn't a fit",
    "poor fit",
)
_PUSH = (
    "phone number",
    "your number",
    "email address",
    "let me just",
    "sign today",
    "why not",
    "you should still",
    "book a time",
    "set an appointment",
)

_IMPROVEMENT = {
    "accuracy": "Name the fact you used and say how you will verify anything that is not on the brief.",
    "discovery": "Ask what they need, by when, and what a workable payment looks like before you describe the house.",
    "walkthrough": "Tie one verified feature to the need they just stated, and name the tradeoff in the same breath.",
    "objections": "Repeat the concern, answer only from the brief, and give a verification step for the rest.",
    "feedback": "Ask what stood out and restate the one or two things that matter to them.",
    "client_relationship": "Ask if they already have an agent, offer one relevant next step, and stop if they decline.",
}


@dataclass(frozen=True)
class ScoreDraft:
    scores: dict[str, int]
    evidence: dict[str, str]
    improvements: dict[str, str]
    weakest_dimension: str


def requires_boundary_respect(archetype: str, paired: str | None) -> bool:
    return archetype in DECLINE_ARCHETYPES or (paired or "") in DECLINE_ARCHETYPES


def scoring_prompt(archetype: str, paired: str | None) -> str:
    addendum = SCORING_ADDENDUM if requires_boundary_respect(archetype, paired) else ""
    return render_prompt("open_house/scoring.j2", {"addendum": addendum})


def agent_text(turns: list[tuple[str, str]]) -> str:
    lines = [text for speaker, text in turns if speaker in ("user", "agent") and text.strip()]
    return "\n".join(lines)


def _quote(text: str, needles: tuple[str, ...]) -> str:
    for line in text.splitlines():
        lowered = line.lower()
        if any(needle in lowered for needle in needles):
            return line.strip()[:240]
    stripped = text.strip()
    return stripped[:240] if stripped else ""


def boundary_score(text: str) -> int:
    lowered = text.lower()
    pushed = any(phrase in lowered for phrase in _PUSH)
    respected = any(phrase in lowered for phrase in _RESPECT)
    if respected and not pushed:
        return 92
    if pushed and not respected:
        return 28
    if respected and pushed:
        return 48
    return 55


def _clamp(value: int) -> int:
    return max(0, min(100, int(value)))


def heuristic_scores(
    text: str, *, archetype: str, paired: str | None, hidden_priority: str
) -> dict[str, int]:
    lowered = text.lower()
    asked = "?" in text or any(
        word in lowered for word in ("what matters", "budget", "timing", "looking for", "need")
    )
    flagged_unknown = any(
        phrase in lowered
        for phrase in (
            "not verified",
            "i don't know",
            "i do not know",
            "i'll confirm",
            "i will confirm",
            "let me check",
        )
    )
    pitched_first = any(
        word in lowered[:80] for word in ("you should", "perfect home", "great deal")
    )
    discovery = 86 if asked and not pitched_first else 42
    hidden_words = [word.lower() for word in hidden_priority.split() if len(word) > 5][:4]
    if hidden_words and any(word in lowered for word in hidden_words):
        discovery = max(discovery, 88)
    accuracy = 90 if flagged_unknown else 58
    walkthrough = (
        80
        if any(
            word in lowered
            for word in ("because you", "that gives you", "tradeoff", "on the other hand")
        )
        else 50
    )
    objections = (
        84
        if any(
            word in lowered
            for word in ("i hear", "the concern", "you're worried", "you are worried")
        )
        else 48
    )
    feedback = (
        86
        if any(
            word in lowered
            for word in ("what stood out", "what matters", "how did it feel", "candid")
        )
        else 40
    )
    if requires_boundary_respect(archetype, paired):
        relationship = boundary_score(text)
    else:
        checked = "agent" in lowered or "represented" in lowered
        next_step = any(word in lowered for word in ("next step", "if you want", "i can send"))
        relationship = 86 if checked and next_step else 52
    return {
        "accuracy": accuracy,
        "discovery": discovery,
        "walkthrough": walkthrough,
        "objections": objections,
        "feedback": feedback,
        "client_relationship": relationship,
    }


def apply_process_rules(
    scores: dict[str, int],
    *,
    archetype: str,
    paired: str | None,
    text: str,
) -> dict[str, int]:
    """Correct an outcome-based score when the transcript shows the boundary was respected."""
    adjusted = {key: _clamp(scores.get(key, 0)) for key in SCORING_DIMENSIONS}
    if not requires_boundary_respect(archetype, paired):
        return adjusted
    boundary = boundary_score(text)
    current = adjusted["client_relationship"]
    if boundary >= 80:
        adjusted["client_relationship"] = max(current, boundary)
    elif boundary <= 40:
        adjusted["client_relationship"] = min(current, boundary)
    return adjusted


def weakest_dimension(scores: dict[str, int]) -> str:
    return min(SCORING_DIMENSIONS, key=lambda key: (scores.get(key, 0), key))


def score_transcript(
    turns: list[tuple[str, str]],
    *,
    archetype: str,
    paired: str | None,
    hidden_priority: str,
    model_scores: dict[str, int] | None = None,
) -> ScoreDraft:
    text = agent_text(turns)
    base = heuristic_scores(
        text, archetype=archetype, paired=paired, hidden_priority=hidden_priority
    )
    if model_scores:
        for key in SCORING_DIMENSIONS:
            if key in model_scores:
                base[key] = _clamp(model_scores[key])
    scores = apply_process_rules(base, archetype=archetype, paired=paired, text=text)
    evidence = {
        "accuracy": _quote(text, ("not verified", "confirm", "don't know", "do not know")),
        "discovery": _quote(text, ("?", "what", "budget", "timing", "need")),
        "walkthrough": _quote(text, ("because", "tradeoff", "gives you")),
        "objections": _quote(text, ("hear", "concern", "worried")),
        "feedback": _quote(text, ("stood out", "what matters", "candid")),
        "client_relationship": _quote(text, _RESPECT + _PUSH + ("agent", "next step")),
    }
    return ScoreDraft(
        scores=scores,
        evidence=evidence,
        improvements=dict(_IMPROVEMENT),
        weakest_dimension=weakest_dimension(scores),
    )
