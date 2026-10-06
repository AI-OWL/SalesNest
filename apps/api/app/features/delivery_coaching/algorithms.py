"""
Delivery coaching rules.

Track A (skill) uses fixed thresholds and never reads pace, pitch, or energy.
Track B (how the rep naturally talks) only picks a sentence. It is not a score.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

FILLER_WORDS = (
    "um",
    "uh",
    "like",
    "you know",
    "literally",
    "basically",
    "sort of",
    "kind of",
    "i mean",
)

# Fixed for every rep. Not adjusted to anyone's own pace or pitch.
FILLER_PER_MINUTE = 4.0
INTERRUPTION_LIMIT = 3
TRAILING_VOLUME_FLOOR = 0.35
MIN_CALL_SECONDS = 30
STYLE_WINDOW = 8
RECALIBRATE_CALLS = 5

TRACK_A_EVENTS = frozenset({"filler_word", "interruption", "trailing_volume_on_close"})

# Words that must never reach a rep, manager, or owner screen.
BANNED_UI_TERMS = ("profile", "personality", "baseline", "style tag", "disc")


@dataclass(frozen=True)
class CallDeliveryFacts:
    duration_seconds: float
    word_count: int
    filler_count: int
    interruption_count: int
    trailing_volume: Optional[float] = None
    pitch_range: Optional[float] = None
    volume_variance: Optional[float] = None
    pause_after_question_seconds: Optional[float] = None


@dataclass(frozen=True)
class SkillFlag:
    event_type: str
    severity_or_value: float


@dataclass(frozen=True)
class StyleSnapshot:
    baseline_wpm: Optional[float]
    baseline_pitch_range: Optional[float]
    baseline_energy_level: Optional[str]
    baseline_pause_tendency: Optional[float]
    sample_count: int
    confidence_level: str


@dataclass(frozen=True)
class CoachingChoice:
    message: str
    template_id: str
    style_tag_used: str
    event_type: Optional[str]


def confidence_level(sample_count: int, *, disputed_at: Optional[int] = None) -> str:
    """Low until 5 calls, medium until 15, high after that.

    A rep who says the description is wrong stays low until five newer calls land.
    """
    if disputed_at is not None and sample_count < disputed_at + RECALIBRATE_CALLS:
        return "low"
    if sample_count < 5:
        return "low"
    if sample_count < 15:
        return "medium"
    return "high"


def skill_flags(facts: CallDeliveryFacts) -> List[SkillFlag]:
    """Universal delivery flags. Pitch, energy, and pause are not read here."""
    flags: List[SkillFlag] = []
    minutes = facts.duration_seconds / 60 if facts.duration_seconds >= MIN_CALL_SECONDS else 0
    if minutes > 0:
        rate = facts.filler_count / minutes
        if rate > FILLER_PER_MINUTE:
            flags.append(SkillFlag("filler_word", round(rate, 2)))
    if facts.interruption_count > INTERRUPTION_LIMIT:
        flags.append(SkillFlag("interruption", float(facts.interruption_count)))
    if facts.trailing_volume is not None and facts.trailing_volume < TRAILING_VOLUME_FLOOR:
        flags.append(SkillFlag("trailing_volume_on_close", round(facts.trailing_volume, 3)))
    return flags


def delivery_skill_score(flags: list[SkillFlag]) -> int:
    """Same penalties for every rep. Style fields are not parameters."""
    score = 100
    kinds = {flag.event_type for flag in flags}
    if "filler_word" in kinds:
        score -= 15
    if "interruption" in kinds:
        score -= 20
    if "trailing_volume_on_close" in kinds:
        score -= 15
    return max(0, score)


def energy_tag(pitch_range: float | None, volume_variance: float | None) -> str | None:
    """Descriptive bin for message wording. Not a grade and not a personality type."""
    marks: list[str] = []
    if pitch_range is not None:
        if pitch_range < 40:
            marks.append("low")
        elif pitch_range > 120:
            marks.append("high")
        else:
            marks.append("medium")
    if volume_variance is not None:
        if volume_variance < 0.04:
            marks.append("low")
        elif volume_variance > 0.12:
            marks.append("high")
        else:
            marks.append("medium")
    if not marks:
        return None
    if marks.count("high") > marks.count("low") and "high" in marks:
        return "high"
    if marks.count("low") > marks.count("high") and "low" in marks:
        return "low"
    return "medium"


def build_style(samples: list[CallDeliveryFacts], *, disputed_at: int | None = None) -> StyleSnapshot:
    window = samples[-STYLE_WINDOW:]
    count = len(samples)
    wpms = [_wpm(row) for row in window]
    wpms = [value for value in wpms if value is not None]
    pitches = [row.pitch_range for row in window if row.pitch_range is not None]
    variances = [row.volume_variance for row in window if row.volume_variance is not None]
    pauses = [
        row.pause_after_question_seconds
        for row in window
        if row.pause_after_question_seconds is not None
    ]
    pitch = _mean(pitches)
    variance = _mean(variances)
    return StyleSnapshot(
        baseline_wpm=_mean(wpms),
        baseline_pitch_range=pitch,
        baseline_energy_level=energy_tag(pitch, variance),
        baseline_pause_tendency=_mean(pauses),
        sample_count=count,
        confidence_level=confidence_level(count, disputed_at=disputed_at),
    )


def select_message(
    flags: list[SkillFlag],
    style: StyleSnapshot | None,
    *,
    personalization_enabled: bool,
) -> CoachingChoice | None:
    """Pick wording. The flag and its score do not change with the sentence."""
    primary = _primary_flag(flags)
    if primary is None:
        return None
    energy = style.baseline_energy_level if style else None
    personalized = (
        personalization_enabled
        and style is not None
        and style.confidence_level in {"medium", "high"}
        and energy in {"low", "high"}
    )
    tag = energy if personalized else "universal"
    text = _TEMPLATES[primary.event_type][tag if personalized else "universal"]
    return CoachingChoice(
        message=text,
        template_id=f"{primary.event_type}.{tag if personalized else 'universal'}",
        style_tag_used=tag if personalized else "universal",
        event_type=primary.event_type,
    )


def pace_sentence(style: StyleSnapshot | None) -> str | None:
    if style is None or style.baseline_wpm is None or style.sample_count < 1:
        return None
    pace = int(round(style.baseline_wpm))
    calls = style.sample_count
    return f"You tend to talk at about {pace} words a minute, from your last {min(calls, STYLE_WINDOW)} calls."


def manager_skill_line(name: str, event_type: str, flagged_calls: int, recent_calls: int, already_told: bool) -> str:
    what = _MANAGER_FACT[event_type]
    told = f" {name} already got a tip on this." if already_told else ""
    return (
        f"{name}'s {what} — flagged on {flagged_calls} of the last {recent_calls} calls.{told}"
    )


def owner_pattern_line(event_type: str, flagged_calls: int, sample_calls: int) -> str:
    label = _OWNER_FACT[event_type]
    return f"{label} showed up on {flagged_calls} of {sample_calls} calls."


def contains_banned_term(text: str) -> bool:
    lowered = text.lower()
    return any(term in lowered for term in BANNED_UI_TERMS)


def facts_from_turns(
    turns: list[dict],
    duration_seconds: float,
) -> CallDeliveryFacts:
    user_turns = [turn for turn in turns if _speaker(turn) == "user"]
    text = " ".join(_text(turn) for turn in user_turns)
    words = text.split()
    fillers = _count_fillers(text.lower())
    interruptions = sum(1 for turn in user_turns if _interrupted(turn))
    trailing = _optional_float(_last_meta(user_turns, "trailing_volume"))
    if trailing is None:
        trailing = _optional_float(_last_meta(user_turns, "volume_end"))
    pitch = _optional_float(_last_meta(user_turns, "pitch_range"))
    variance = _optional_float(_last_meta(user_turns, "volume_variance"))
    pause = _mean_pause_after_question(turns)
    return CallDeliveryFacts(
        duration_seconds=max(0.0, duration_seconds),
        word_count=len(words),
        filler_count=fillers,
        interruption_count=interruptions,
        trailing_volume=trailing,
        pitch_range=pitch,
        volume_variance=variance,
        pause_after_question_seconds=pause,
    )


_TEMPLATES: dict[str, dict[str, str]] = {
    "trailing_volume_on_close": {
        "universal": "Your volume drops near the end of your close. Keep it steady through your last sentence.",
        "low": "Your calm tone builds trust. Keep that same energy through your very last line. It tends to fade near the end.",
        "high": "You bring strong energy. Make sure it carries all the way to the close instead of dropping off at the end.",
    },
    "filler_word": {
        "universal": "A few filler words showed up on this call. Pause instead of filling the gap.",
        "low": "You usually leave room between thoughts. On this call a few fillers slipped in. A short pause still fits better than filling the gap.",
        "high": "You move quickly, and a few fillers showed up when you sped up. Leave a beat before the next point.",
    },
    "interruption": {
        "universal": "You talked over the prospect more than a few times. Let them finish the sentence.",
        "low": "You usually give people room. On this call you stepped in before they finished. Let the sentence land.",
        "high": "You jump in fast. On this call that meant talking over the prospect. Let them finish, then answer.",
    },
}

_MANAGER_FACT = {
    "trailing_volume_on_close": "volume drops near the end of the pitch",
    "filler_word": "filler words are above the usual limit",
    "interruption": "interruptions are above the usual limit",
}

_OWNER_FACT = {
    "trailing_volume_on_close": "Volume drops at the close",
    "filler_word": "Filler words above the limit",
    "interruption": "Talking over the prospect",
}

_SEVERITY = {"interruption": 3, "trailing_volume_on_close": 2, "filler_word": 1}


def _primary_flag(flags: list[SkillFlag]) -> SkillFlag | None:
    ranked = [flag for flag in flags if flag.event_type in TRACK_A_EVENTS]
    if not ranked:
        return None
    return sorted(ranked, key=lambda flag: _SEVERITY.get(flag.event_type, 0), reverse=True)[0]


def _wpm(facts: CallDeliveryFacts) -> float | None:
    if facts.duration_seconds < MIN_CALL_SECONDS or facts.word_count <= 0:
        return None
    return facts.word_count / (facts.duration_seconds / 60)


def _mean(values: list[float]) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def _speaker(turn: dict) -> str:
    raw = str(turn.get("speaker") or turn.get("role") or "").lower()
    if raw in {"user", "rep", "salesrep"}:
        return "user"
    return "other"


def _text(turn: dict) -> str:
    return str(turn.get("message") or turn.get("text") or "")


def _count_fillers(text: str) -> int:
    import re

    total = 0
    for word in sorted(FILLER_WORDS, key=len, reverse=True):
        if " " in word:
            total += len(re.findall(re.escape(word), text))
        else:
            total += len(re.findall(rf"\b{re.escape(word)}\b", text))
    return total


def _interrupted(turn: dict) -> bool:
    meta = turn.get("metadata") or turn.get("transcript_metadata") or {}
    if isinstance(meta, dict) and meta.get("interrupted") is True:
        return True
    start = _text(turn).lower().strip()
    return start.startswith(("wait ", "hold on", "let me stop"))


def _last_meta(turns: list[dict], key: str):
    for turn in reversed(turns):
        meta = turn.get("metadata") or turn.get("transcript_metadata") or {}
        if isinstance(meta, dict) and meta.get(key) is not None:
            return meta.get(key)
    return None


def _optional_float(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:  # NaN
        return None
    return number


def _mean_pause_after_question(turns: list[dict]) -> float | None:
    gaps: list[float] = []
    for index, turn in enumerate(turns[:-1]):
        if _speaker(turn) != "other":
            continue
        if "?" not in _text(turn):
            continue
        nxt = turns[index + 1]
        if _speaker(nxt) != "user":
            continue
        start = _optional_float(turn.get("timestamp_seconds"))
        end = _optional_float(nxt.get("timestamp_seconds"))
        if start is None or end is None or end < start:
            continue
        gaps.append(end - start)
    return _mean(gaps)
