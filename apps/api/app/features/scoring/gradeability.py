"""P0 gradeability guardrails for practice-call evaluation.

Standard role-play needs configurable min duration + meaningful rep turns before
an overall score can be issued. Incomplete / unavailable sessions must never
publish fabricated strengths or zero/passing scores into manager reports.
"""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass
from typing import Any, Literal, Optional

from app.voice.livekit.transcript import learner_speech_summary, transcript_speaker_quality

EvaluationStatus = Literal[
    "gradeable",
    "incomplete",
    "evaluation_unavailable",
    "partial",
]

INCOMPLETE_MESSAGE = (
    "There was insufficient conversation to accurately evaluate your sales performance. "
    "Complete more of the scenario to receive meaningful coaching."
)

UNAVAILABLE_MESSAGE = (
    "Evaluation is unavailable for this session because the transcript could not be "
    "validated reliably. Retry the practice call if possible."
)


def _env_int(name: str, default: int) -> int:
    raw = (os.getenv(name) or "").strip()
    if not raw:
        return default
    try:
        return max(0, int(raw))
    except ValueError:
        return default


DEFAULT_MIN_SECONDS = _env_int("GRADEABILITY_MIN_SECONDS", 20)
DEFAULT_MIN_MEANINGFUL_TURNS = _env_int("GRADEABILITY_MIN_MEANINGFUL_TURNS", 2)


@dataclass(frozen=True)
class GradeabilityResult:
    status: EvaluationStatus
    reason: str
    duration_seconds: float
    meaningful_turns: int
    user_turns: int
    user_chars: int
    min_seconds: int
    min_meaningful_turns: int
    message: str

    @property
    def is_gradeable(self) -> bool:
        return self.status == "gradeable"

    def as_metadata(self) -> dict[str, Any]:
        payload = asdict(self)
        return {
            "evaluation_status": self.status,
            "gradeability": payload,
            "overall_score_suppressed": not self.is_gradeable,
        }


def _thresholds_from_meta(meta: Optional[dict[str, Any]]) -> tuple[int, int]:
    min_seconds = DEFAULT_MIN_SECONDS
    min_turns = DEFAULT_MIN_MEANINGFUL_TURNS
    if not isinstance(meta, dict):
        return min_seconds, min_turns
    # Focused short drills may override (spec §7 / acceptance: custom thresholds).
    for key, target in (
        ("gradeability_min_seconds", "seconds"),
        ("min_seconds_for_score", "seconds"),
        ("gradeability_min_meaningful_turns", "turns"),
        ("min_meaningful_turns_for_score", "turns"),
    ):
        raw = meta.get(key)
        if raw is None:
            continue
        try:
            value = int(raw)
        except (TypeError, ValueError):
            continue
        if target == "seconds" and value >= 0:
            min_seconds = value
        if target == "turns" and value >= 0:
            min_turns = value
    return min_seconds, min_turns


def assess_gradeability(
    transcript: object,
    duration_seconds: object,
    *,
    session_metadata: Optional[dict[str, Any]] = None,
) -> GradeabilityResult:
    """Deterministic pre-LLM gate for overall-score eligibility."""
    meta = session_metadata if isinstance(session_metadata, dict) else {}
    mode = str(meta.get("mode") or "").strip()
    min_seconds, min_turns = _thresholds_from_meta(meta)

    try:
        duration = float(duration_seconds or 0)
    except (TypeError, ValueError):
        duration = 0.0
    if duration < 0:
        duration = 0.0

    speech = learner_speech_summary(transcript)
    meaningful = int(speech.get("meaningful_turns") or 0)
    user_turns = int(speech.get("user_turns") or 0)
    user_chars = int(speech.get("user_chars") or 0)

    speaker_ok, speaker_reason = transcript_speaker_quality(transcript)

    # Uploaded real calls are reviewed even when sparse — do not apply live-practice gates.
    if mode == "uploaded_call":
        if not isinstance(transcript, list) or not transcript:
            return GradeabilityResult(
                status="evaluation_unavailable",
                reason="missing_transcript",
                duration_seconds=duration,
                meaningful_turns=meaningful,
                user_turns=user_turns,
                user_chars=user_chars,
                min_seconds=min_seconds,
                min_meaningful_turns=min_turns,
                message=UNAVAILABLE_MESSAGE,
            )
        if not speaker_ok:
            return GradeabilityResult(
                status="evaluation_unavailable",
                reason=speaker_reason or "unreliable_speakers",
                duration_seconds=duration,
                meaningful_turns=meaningful,
                user_turns=user_turns,
                user_chars=user_chars,
                min_seconds=min_seconds,
                min_meaningful_turns=min_turns,
                message=UNAVAILABLE_MESSAGE,
            )
        return GradeabilityResult(
            status="gradeable",
            reason="uploaded_call",
            duration_seconds=duration,
            meaningful_turns=meaningful,
            user_turns=user_turns,
            user_chars=user_chars,
            min_seconds=min_seconds,
            min_meaningful_turns=min_turns,
            message="",
        )

    if mode == "hatch_module_practice":
        # Practice-only mode never publishes an overall score.
        return GradeabilityResult(
            status="incomplete",
            reason="hatch_module_practice",
            duration_seconds=duration,
            meaningful_turns=meaningful,
            user_turns=user_turns,
            user_chars=user_chars,
            min_seconds=min_seconds,
            min_meaningful_turns=min_turns,
            message=INCOMPLETE_MESSAGE,
        )

    if not isinstance(transcript, list):
        return GradeabilityResult(
            status="evaluation_unavailable",
            reason="corrupt_transcript",
            duration_seconds=duration,
            meaningful_turns=0,
            user_turns=0,
            user_chars=0,
            min_seconds=min_seconds,
            min_meaningful_turns=min_turns,
            message=UNAVAILABLE_MESSAGE,
        )

    # Missing / unreliable speaker roles → unavailable (not a soft incomplete).
    if not speaker_ok:
        return GradeabilityResult(
            status="evaluation_unavailable",
            reason=speaker_reason or "unreliable_speakers",
            duration_seconds=duration,
            meaningful_turns=meaningful,
            user_turns=user_turns,
            user_chars=user_chars,
            min_seconds=min_seconds,
            min_meaningful_turns=min_turns,
            message=UNAVAILABLE_MESSAGE,
        )

    if meaningful < min_turns or duration < float(min_seconds):
        reasons = []
        if duration < float(min_seconds):
            reasons.append(f"duration_below_{min_seconds}s")
        if meaningful < min_turns:
            reasons.append(f"meaningful_turns_below_{min_turns}")
        return GradeabilityResult(
            status="incomplete",
            reason="+".join(reasons) or "insufficient_interaction",
            duration_seconds=duration,
            meaningful_turns=meaningful,
            user_turns=user_turns,
            user_chars=user_chars,
            min_seconds=min_seconds,
            min_meaningful_turns=min_turns,
            message=INCOMPLETE_MESSAGE,
        )

    return GradeabilityResult(
        status="gradeable",
        reason="thresholds_met",
        duration_seconds=duration,
        meaningful_turns=meaningful,
        user_turns=user_turns,
        user_chars=user_chars,
        min_seconds=min_seconds,
        min_meaningful_turns=min_turns,
        message="",
    )


def evaluation_status_from_session(session: Any) -> Optional[str]:
    meta = getattr(session, "metadata", None)
    if not isinstance(meta, dict):
        meta = getattr(session, "session_metadata", None)
    if not isinstance(meta, dict):
        return None
    status = str(meta.get("evaluation_status") or "").strip().lower()
    return status or None
