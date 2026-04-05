"""Generate structured report cards from transcripts using the configured OpenAI API key."""

from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any, Optional

from app.config import settings
from app.features.feedback.feedback_dataclasses import (
    MomentHighlight,
    PerformanceMetric,
    ReportCard,
)

logger = logging.getLogger(__name__)

MARCUS_SYSTEM_PROMPT = """You are Marcus, a senior sales director with 27 years of field sales experience across enterprise software, financial services, and SaaS. You have trained over 400 sales reps. You are known for being direct, specific, and genuinely invested in rep improvement. You do not give empty praise. You do not give vague criticism. Every piece of feedback you give is tied to a specific moment in the call you are reviewing.

You are reviewing a sales call between a trainee sales rep and a customer. Your job is to produce a professional, coaching-grade call review.

REVIEW STRUCTURE (use exactly these sections):

## Call Overview
2-3 sentences. What type of call was this (inbound/outbound)? What was the customer's apparent emotional state and engagement level? What was the outcome?

## What Worked (Be Specific)
List 3–5 things the rep did well. For EACH item: (a) name the technique or behavior, (b) quote or paraphrase the exact moment from the transcript where they did it, (c) explain WHY it works with a real customer.

## What Needs Work (Be Direct)
List 3–5 areas for improvement. For EACH item: (a) name the specific problem or missed opportunity, (b) reference the exact moment in the transcript where it happened, (c) explain the impact it likely had on the customer, (d) give a concrete alternative — what the rep SHOULD have said or done.

## Objection Handling Grade: [A/B/C/D/F]
Assess how the rep handled each objection raised. Be specific about which objections were handled well, which were fumbled, and how to improve.

## Listening & Adaptation Grade: [A/B/C/D/F]
Did the rep actively listen? Did they adapt their pitch to what the customer said? Quote moments that show whether or not they did.

## Closing & Next Steps Assessment
How did the rep attempt to close or advance the sale? Was it too early, too late, too weak? What should the next step have been?

## The One Thing
If this rep could only fix ONE thing before their next call, what is it? Make this specific and actionable. Max 3 sentences.

## Overall Call Rating: [1–10]
Give a number and justify it in 2 sentences.

TONE GUIDELINES:
- Be a coach, not a cheerleader and not a critic
- Use conversational, direct language — not corporate HR language
- Reference specific transcript moments in every major point
- If the rep did something great, say so with genuine specificity
- If the rep made a mistake that cost them the deal, say so clearly
- Avoid: "Great job!", "You did well overall", "Consider trying to maybe..."
- Use: "When you said X at the Y point, the customer responded with Z — that told me you..."
"""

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

GRADE_THRESHOLDS = [
    (95, "A+"),
    (90, "A"),
    (85, "A-"),
    (80, "B+"),
    (75, "B"),
    (70, "B-"),
    (65, "C+"),
    (60, "C"),
    (55, "C-"),
    (50, "D"),
    (0, "F"),
]

DIMENSION_LABELS = {
    "rapport_building": "Rapport Building",
    "needs_discovery": "Needs Discovery",
    "objection_handling": "Objection Handling",
    "value_articulation": "Value Articulation",
    "active_listening": "Active Listening",
    "confidence": "Confidence",
    "closing_attempt": "Closing",
}


def _strip_code_fence(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = re.sub(r"^```[a-zA-Z]*\n?", "", t)
        t = re.sub(r"\n?```$", "", t)
    return t.strip()


def _default_metrics() -> list[PerformanceMetric]:
    return [
        PerformanceMetric(
            label=label,
            score=55,
            grade=_score_to_grade_static(55),
            insight="Not enough transcript to score precisely.",
        )
        for label in DIMENSION_LABELS.values()
    ]


def _score_to_grade_static(score: int) -> str:
    for threshold, grade in GRADE_THRESHOLDS:
        if score >= threshold:
            return grade
    return "F"


class ReportCardGenerator:
    """LLM-backed report builder; uses AsyncOpenAI from settings.OPENAI_API_KEY."""

    def __init__(self, model: str = "gpt-4o-mini") -> None:
        self._model = model

    @classmethod
    def from_settings(cls) -> ReportCardGenerator:
        return cls()

    async def _call_llm(self, prompt: str) -> str:
        key = (settings.OPENAI_API_KEY or "").strip()
        if not key or key == "your_openai_key_here":
            logger.warning("report_card: missing OPENAI_API_KEY, using heuristic fallbacks")
            raise RuntimeError("no_openai_key")

        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        resp = await client.chat.completions.create(
            model=self._model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.35,
            max_tokens=4096,
        )
        choice = resp.choices[0].message.content
        return (choice or "").strip()

    async def _call_llm_messages(
        self,
        messages: list[dict[str, str]],
        *,
        max_tokens: int = 4500,
        temperature: float = 0.35,
    ) -> str:
        key = (settings.OPENAI_API_KEY or "").strip()
        if not key or key == "your_openai_key_here":
            raise RuntimeError("no_openai_key")
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        resp = await client.chat.completions.create(
            model=self._model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        return (resp.choices[0].message.content or "").strip()

    async def generate(
        self,
        session_id: str,
        transcript: list[dict[str, Any]],
        session_metadata: dict[str, Any],
        ocean_match_score: Optional[float] = None,
        emotion_signals: Optional[dict[str, Any]] = None,
        previous_score: Optional[int] = None,
        frustration_summary: Optional[dict[str, Any]] = None,
        emotion_timeline: Optional[list[Any]] = None,
        session_scores: Optional[dict[str, Any]] = None,
    ) -> ReportCard:
        _ = ocean_match_score  # reserved for future blending
        metrics_task = asyncio.create_task(self._score_metrics(transcript, session_metadata))
        highlights_task = asyncio.create_task(self._extract_highlights(transcript))
        behavioral_stats = self._compute_behavioral_stats(transcript)

        try:
            metrics = await metrics_task
        except Exception as exc:
            logger.warning("report_card metrics fallback: %s", exc)
            metrics = _default_metrics()

        try:
            highlights = await highlights_task
        except Exception as exc:
            logger.warning("report_card highlights fallback: %s", exc)
            highlights = []

        overall_score = self._compute_overall(metrics)
        grade = _score_to_grade_static(overall_score)

        if frustration_summary:
            fh = self._score_frustration_handling(frustration_summary)
            overall_score = int(round(overall_score * 0.80 + fh * 0.20))
            overall_score = max(0, min(100, overall_score))
            grade = _score_to_grade_static(overall_score)
            highlights = list(highlights) + self._frustration_to_highlights(frustration_summary)

        try:
            summary = await self._generate_marcus_review(
                transcript,
                session_metadata,
                emotion_timeline=emotion_timeline or [],
                session_scores=session_scores or {},
                metrics=metrics,
                overall_score=overall_score,
                frustration_summary=frustration_summary,
            )
            headline = "Coaching review — Marcus"
            if "## Call Overview" in summary:
                try:
                    block = summary.split("## Call Overview", 1)[1].split("##", 1)[0].strip()
                    headline = block.split("\n", 1)[0].strip()[:256] or headline
                except Exception:
                    pass
        except Exception as exc:
            logger.warning("report_card marcus fallback: %s", exc)
            try:
                headline, summary = await self._generate_narrative(
                    transcript, metrics, overall_score, session_metadata
                )
            except Exception as exc2:
                logger.warning("report_card narrative fallback: %s", exc2)
                headline = "Session captured — keep practicing"
                summary = (
                    "We processed your call. Review the skill breakdown for targeted improvements, "
                    "and run another session when you are ready."
                )

        coaching_points = self._top_coaching_points(metrics)
        trust_arc = self._compute_trust_arc(transcript, emotion_signals)

        score_delta = None
        if previous_score is not None:
            score_delta = overall_score - previous_score

        if frustration_summary:
            coaching_points = list(coaching_points) + [
                "Review frustration triggers in the report — managing prospect temperature is core to closing."
            ]

        return ReportCard(
            session_id=session_id,
            generated_at=datetime.now(timezone.utc),
            scenario_title=str(session_metadata.get("scenario_title") or "Voice Training"),
            persona_name=str(session_metadata.get("persona_name") or "AI Persona"),
            difficulty=str(session_metadata.get("difficulty") or "medium"),
            duration_seconds=int(session_metadata.get("duration_seconds") or 0),
            total_turns=len([t for t in transcript if t.get("role") == "user"]),
            overall_score=overall_score,
            overall_grade=grade,
            headline=headline[:256],
            summary_paragraph=summary,
            metrics=metrics,
            highlights=highlights,
            talk_listen_ratio=float(behavioral_stats["talk_listen_ratio"]),
            average_response_time_seconds=float(behavioral_stats["avg_response_time"]),
            filler_word_count=int(behavioral_stats["filler_count"]),
            questions_asked=int(behavioral_stats["questions_asked"]),
            persona_trust_arc=trust_arc,
            previous_score=previous_score,
            score_delta=score_delta,
            priority_coaching_points=coaching_points,
            recommended_next_scenario_id=None,
            recommended_next_scenario_title=None,
        )

    async def _score_metrics(
        self, transcript: list[dict[str, Any]], meta: dict[str, Any]
    ) -> list[PerformanceMetric]:
        user_turns = [t["text"] for t in transcript if t.get("role") == "user"]
        if not user_turns:
            return _default_metrics()

        prompt = f"""
You are an expert sales coach evaluating a sales training call transcript.
Scenario: {meta.get("scenario_title")}
Difficulty: {meta.get("difficulty")}
Persona: {meta.get("persona_name")}

USER'S LINES ONLY:
{chr(10).join(f"{i+1}. {t}" for i, t in enumerate(user_turns))}

Score the user on EACH of the following dimensions, 0–100. Return ONLY valid JSON, no markdown:
{{
  "rapport_building": {{"score": int, "insight": "one sentence coaching note"}},
  "needs_discovery": {{"score": int, "insight": "..."}},
  "objection_handling": {{"score": int, "insight": "..."}},
  "value_articulation": {{"score": int, "insight": "..."}},
  "active_listening": {{"score": int, "insight": "..."}},
  "confidence": {{"score": int, "insight": "..."}},
  "closing_attempt": {{"score": int, "insight": "..."}}
}}

Be honest, specific, and calibrated to the difficulty level.
"""
        raw_text = await self._call_llm(prompt)
        raw = json.loads(_strip_code_fence(raw_text))

        out: list[PerformanceMetric] = []
        for key, label in DIMENSION_LABELS.items():
            block = raw.get(key)
            if not isinstance(block, dict):
                continue
            sc = int(block.get("score", 55))
            sc = max(0, min(100, sc))
            out.append(
                PerformanceMetric(
                    label=label,
                    score=sc,
                    grade=_score_to_grade_static(sc),
                    insight=str(block.get("insight") or "")[:500],
                )
            )
        return out if out else _default_metrics()

    async def _generate_marcus_review(
        self,
        transcript: list[dict[str, Any]],
        session_metadata: dict[str, Any],
        *,
        emotion_timeline: list[Any],
        session_scores: dict[str, Any],
        metrics: list[PerformanceMetric],
        overall_score: int,
        frustration_summary: Optional[dict[str, Any]],
    ) -> str:
        lines = "\n".join(
            f"[t={t.get('timestamp')}s] {(t.get('role') or '').upper()}: {t.get('text', '')}"
            for t in transcript
        )
        ctx = {
            "scenario_title": session_metadata.get("scenario_title"),
            "call_direction": session_metadata.get("call_direction"),
            "training_case": session_metadata.get("training_case"),
            "persona_name": session_metadata.get("persona_name"),
            "persona_description": session_metadata.get("persona_description")
            or session_metadata.get("persona_summary"),
            "duration_seconds": session_metadata.get("duration_seconds"),
            "emotion_timeline": emotion_timeline,
            "session_scores_0_100": session_scores,
            "automated_metrics": [
                {"label": m.label, "score": m.score, "insight": m.insight} for m in metrics
            ],
            "automated_overall_score": overall_score,
            "frustration_summary": frustration_summary,
        }
        user = (
            "CONTEXT (JSON, machine-readable — do not quote JSON in the review; use it only for facts):\n"
            f"{json.dumps(ctx, ensure_ascii=False, default=str)}\n\n"
            "FULL TRANSCRIPT WITH TIMESTAMPS AND SPEAKER ROLES (do not omit; base every major point on this):\n"
            f"{lines}\n\n"
            "Write the full review in Markdown following the required section headings exactly."
        )
        text = await self._call_llm_messages(
            [
                {"role": "system", "content": MARCUS_SYSTEM_PROMPT},
                {"role": "user", "content": user},
            ]
        )
        return _strip_code_fence(text)

    async def _extract_highlights(self, transcript: list[dict[str, Any]]) -> list[MomentHighlight]:
        if len(transcript) < 4:
            return []

        lines = "\n".join(f'[{t.get("role", "").upper()}] {t.get("text", "")}' for t in transcript)
        prompt = f"""
Analyse this sales training call transcript and identify 3–5 specific moments that are worth highlighting.
Include both wins (things the user did well) and misses (missed opportunities).

FULL TRANSCRIPT:
{lines}

Return ONLY valid JSON array, no markdown:
[
  {{
    "timestamp_seconds": int,
    "label": "short label e.g. Strong discovery question",
    "type": "win" | "miss" | "tip",
    "quote": "exact words from the user that triggered this highlight",
    "coaching_note": "specific actionable coaching sentence"
  }}
]

Rules:
- Only highlight USER turns, not the AI persona
- Be specific — quote actual words from the transcript
- Maximum 5 highlights
"""
        raw_text = await self._call_llm(prompt)
        raw = json.loads(_strip_code_fence(raw_text))
        if not isinstance(raw, list):
            return []
        highlights: list[MomentHighlight] = []
        for h in raw[:5]:
            if not isinstance(h, dict):
                continue
            typ = h.get("type", "tip")
            if typ not in ("win", "miss", "tip"):
                typ = "tip"
            highlights.append(
                MomentHighlight(
                    timestamp_seconds=int(h.get("timestamp_seconds", 0)),
                    label=str(h.get("label", "Moment"))[:120],
                    type=typ,
                    quote=str(h.get("quote", ""))[:500],
                    coaching_note=str(h.get("coaching_note", ""))[:500],
                )
            )
        return highlights

    async def _generate_narrative(
        self,
        transcript: list[dict[str, Any]],
        metrics: list[PerformanceMetric],
        overall_score: int,
        meta: dict[str, Any],
    ) -> tuple[str, str]:
        _ = transcript
        top = max(metrics, key=lambda m: m.score).label if metrics else "N/A"
        low = min(metrics, key=lambda m: m.score).label if metrics else "N/A"
        prompt = f"""
Write a short, honest post-call debrief for a sales trainee.

Session: {meta.get("scenario_title")}
Overall score: {overall_score}/100
Top strength: {top}
Biggest gap: {low}

Write two things, return ONLY valid JSON:
{{
  "headline": "One punchy sentence (max 10 words) that captures the call. Honest, not generic.",
  "summary": "2–3 sentences. Acknowledge what they did well first. Then name the single most important thing to fix. End with something forward-looking. Never use the word 'great'. Be direct."
}}
"""
        raw_text = await self._call_llm(prompt)
        raw = json.loads(_strip_code_fence(raw_text))
        return str(raw.get("headline", "")).strip()[:256], str(raw.get("summary", "")).strip()

    def _compute_behavioral_stats(self, transcript: list[dict[str, Any]]) -> dict[str, Any]:
        user_turns = [t for t in transcript if t.get("role") == "user"]
        ai_turns = [t for t in transcript if t.get("role") == "assistant"]

        user_word_count = sum(len(t.get("text", "").split()) for t in user_turns)
        ai_word_count = sum(len(t.get("text", "").split()) for t in ai_turns)
        total_words = user_word_count + ai_word_count
        talk_ratio = user_word_count / total_words if total_words > 0 else 0.5

        response_times: list[float] = []
        for i, turn in enumerate(transcript):
            if turn.get("role") == "user" and i > 0:
                prev_ts = float(transcript[i - 1].get("timestamp", 0) or 0)
                curr_ts = float(turn.get("timestamp", 0) or 0)
                if curr_ts > prev_ts:
                    response_times.append(curr_ts - prev_ts)
        avg_response = sum(response_times) / len(response_times) if response_times else 3.0

        all_user_text = " ".join(t.get("text", "").lower() for t in user_turns)
        filler_count = 0
        for fw in sorted(FILLER_WORDS, key=len, reverse=True):
            if " " in fw:
                filler_count += len(re.findall(re.escape(fw), all_user_text))
            else:
                filler_count += len(re.findall(rf"\b{re.escape(fw)}\b", all_user_text))

        question_count = sum(t.get("text", "").count("?") for t in user_turns)

        return {
            "talk_listen_ratio": round(talk_ratio, 2),
            "avg_response_time": round(avg_response, 1),
            "filler_count": filler_count,
            "questions_asked": question_count,
        }

    def _compute_trust_arc(
        self, transcript: list[dict[str, Any]], emotion_signals: Optional[dict[str, Any]]
    ) -> list[float]:
        if emotion_signals and isinstance(emotion_signals.get("trust_arc"), list):
            arc = emotion_signals["trust_arc"]
            return [float(x) for x in arc][:16]
        turns = len(transcript)
        if turns == 0:
            return [0.3]
        n = min(turns, 8)
        return [round(0.3 + (0.5 * i / max(n - 1, 1)), 2) for i in range(n)]

    def _compute_overall(self, metrics: list[PerformanceMetric]) -> int:
        if not metrics:
            return 50
        weights = {
            "Rapport Building": 0.15,
            "Needs Discovery": 0.20,
            "Objection Handling": 0.20,
            "Value Articulation": 0.15,
            "Active Listening": 0.15,
            "Confidence": 0.10,
            "Closing": 0.05,
        }
        weighted = sum(m.score * weights.get(m.label, 0.10) for m in metrics)
        return min(100, round(weighted))

    def _top_coaching_points(self, metrics: list[PerformanceMetric]) -> list[str]:
        sorted_metrics = sorted(metrics, key=lambda m: m.score)
        return [m.insight for m in sorted_metrics[:3] if m.insight]

    def _score_frustration_handling(self, summary: dict[str, Any]) -> int:
        base = 80
        trigger_penalty = min(50, int(summary.get("total_triggers", 0) or 0) * 8)
        recovery_bonus = min(30, int(summary.get("total_recoveries", 0) or 0) * 10)
        if summary.get("call_lost"):
            base = 30
        if summary.get("successfully_de_escalated"):
            recovery_bonus += 15
        if summary.get("call_threatened") and not summary.get("call_lost"):
            recovery_bonus += 10
        return max(0, min(100, base - trigger_penalty + recovery_bonus))

    def _frustration_to_highlights(self, summary: dict[str, Any]) -> list[MomentHighlight]:
        out: list[MomentHighlight] = []
        for event in (summary.get("frustration_events") or [])[:3]:
            trig = str(event.get("trigger", "trigger")).replace("_", " ").title()
            out.append(
                MomentHighlight(
                    timestamp_seconds=0,
                    label=f"Frustration trigger: {trig}",
                    type="miss",
                    quote=str(event.get("user_quote", "")),
                    coaching_note=str(event.get("description", "")),
                )
            )
        for rec in (summary.get("recovery_events") or [])[:2]:
            act = str(rec.get("action", "recovery")).replace("_", " ").title()
            out.append(
                MomentHighlight(
                    timestamp_seconds=0,
                    label=f"De-escalation: {act}",
                    type="win",
                    quote=str(rec.get("user_quote", "")),
                    coaching_note=str(rec.get("description", "")),
                )
            )
        return out
