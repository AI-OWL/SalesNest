"""
Transcript Analyzer

Uses OpenAI (fast GPT-4o-mini) to analyze sales conversation transcripts and generate
strict, transcript-grounded performance scores and coaching.
Evaluates: tonality, pacing, objection handling (strictly evidence-gated), talk/listen ratio.
"""

import json
import os
from typing import Any, Dict, List

from openai import AsyncOpenAI

from app.lib.human_copy import humanize_scoring_payload
from app.prompts.coach_voice import COACH_VOICE_RULES

# Calls longer than this are read in slices, then scored from those notes so the
# model still covers the opening through the close.
_LONG_TRANSCRIPT_CHARS = 72_000
_SLICE_CHARS = 28_000

# Fast, non-reasoning model so post-call analysis loads in ~2–4 seconds instead of 30–60s.
_SCORING_MODEL = (os.getenv("OPENAI_SCORING_MODEL") or "gpt-4o-mini").strip()


class TranscriptAnalyzer:
    """
    Analyzes sales training transcripts using OpenAI.

    Generates strict, evidence-backed performance scores and verbatim-grounded coaching.
    """

    SCORING_PROMPT = (
        """You are a demanding, 20-year VP of Sales coaching a rep immediately after a live role-play call. You ONLY grade on concrete evidence from the transcript — never vague platitudes, never inflated scores.

"""
        + COACH_VOICE_RULES
        + """

Analyze the transcript strictly and provide scores (0–100) for these dimensions:

1. **Tonality & Confidence** (0–100)
   - Composure, clarity, and directness (no apologetic hedging, filler rambling, or robotic pitch)
   - Adapting tone to the buyer's personality and mood
   - Staying calm and respectful — if the rep irritated the buyer or triggered a hang-up, penalize sharply (≤ 45)

2. **Pacing & Energy** (0–100)
   - Conversational rhythm and concise turns (not info-dumping monologues)
   - Natural progression from opener → discovery → value → next step
   - If the call ended due to dead air / silence timeout, penalize pacing strictly (≤ 40)

3. **Objection Handling** (0–100 OR `null`) — **STRICT EVIDENCE GATE**
   - ONLY count genuine buyer pushback/objections (price, timing, competitor, authority, trust, need) that ACTUALLY appeared verbatim in the buyer's lines AND gave the rep a chance to respond.
   - **IF ZERO OBJECTIONS WERE RAISED OR HANDLED ON THIS CALL**: set `"objection_handling": null` and `"objections": {"total_raised": 0, "total_overcome": 0, "details": []}`. NEVER invent objections and NEVER give a default/free score like 70 or 75 when no objection happened!
   - **IF OBJECTIONS WERE RAISED**: score STRICTLY:
     - 0 overcome / rep dodged, got defensive, or gave up → score 10–30.
     - Partial acknowledgment without uncovering the root cause or moving forward → score 35–59.
     - Empathy + clarifying question + concrete reframe that progressed the buyer → score 75–95.
   - Always make `total_raised` and `total_overcome` match `details[]` exactly.

4. **Talk/Listen Ratio** (0–100)
   - Ideal balance (~40% rep / 60% buyer) with open-ended discovery questions
   - Penalize pitching before asking discovery questions or lecturing over the buyer
   - If the buyer was intentionally terse/introverted, judge whether the rep asked sharp open-ended questions to draw them out

Also provide **PRECISE, TRANSCRIPT-GROUNDED COACHING** (ZERO VAGUE FILLER):
- **Key Strengths** (`strengths`, 2–4 items): Every bullet MUST reference a specific moment or short verbatim quote from the rep's actual words AND explain why it worked with this buyer. BANNED vague phrases: "Great rapport building", "Strong opening", "Good tone".
- **Areas for Improvement** (`improvements`, 2–4 items): Every bullet MUST name the exact mistake/missed moment (quoting what the rep said or failed to ask), explain what it cost them on this call, AND give the exact line or move to try next time. BANNED vague phrases: "Listen more", "Ask better questions", "Handle objections better".
- **Next Steps** (`next_steps`, 1–2 items): Concrete live practice drills to run next with the voice bot, naming the exact skill and moment to fix.
- **What happened** (`what_happened`): 4–6 crisp sentences retelling the call chronologically from greeting to outcome (including if the customer hung up arrogantly or due to silence), citing short phrases from the transcript.
- **Turn-by-turn coaching ("What went wrong")** (`user_turn_coaching`): Provide **2 to 10** concrete entries for the rep's turns whenever the rep spoke (or 1 entry if only 1 turn). Prioritize the exact turns that went wrong, lost control, missed discovery, irritated the buyer, or left an objection unanswered. Each entry MUST have:
  - `user_said`: exact or near-verbatim quote from the Sales Rep in the transcript
  - `what_was_wrong`: specific 1–2 sentence diagnosis of what failed at that exact moment and how the buyer reacted
  - `better_approach`: exact word-for-word spoken line the rep should have said instead (natural, ready to say aloud)
- **Objection Analysis** (`objections`): Only real objections raised by the buyer, each with `objection`, `overcome` (true/false), `rep_response`, and `better_response` (specific spoken script whenever `overcome` is false or could be sharper).

Respond in JSON format only:
{
  "scores": {
    "tonality": 74,
    "pacing": 68,
    "objection_handling": null,
    "talk_listen_ratio": 62,
    "overall": 68
  },
  "objections": {
    "total_raised": 0,
    "total_overcome": 0,
    "details": []
  },
  "strengths": [
    "When you opened with 'I know you're between meetings, can I take 30 seconds?', you respected the buyer's clock and earned permission to continue."
  ],
  "improvements": [
    "When you jumped straight into 'We have an AI platform that boosts revenue 40%' before asking a single question, the buyer went defensive — open by asking what's currently slowing their team down first."
  ],
  "next_steps": [
    "Replay this scenario in Hardcore mode and ask 2 open-ended discovery questions before mentioning your product."
  ],
  "what_happened": "The rep opened with a quick greeting and immediately pitched features without checking what the buyer needed. The buyer pushed back on timing and cut the call short.",
  "user_turn_coaching": [
    {
      "user_said": "Hey, we have an AI platform that boosts revenue 40% — want to see a demo?",
      "what_was_wrong": "You pitched a generic claim before diagnosing any pain, which made the buyer immediately skeptical and guarded.",
      "better_approach": "Before I tell you what we do, how are you currently ramping new reps on tough cold-call objections?"
    }
  ]
}"""
    )

    def __init__(self, api_key: str):
        """
        Initialize transcript analyzer.

        Args:
            api_key: OpenAI API key
        """
        self.client = AsyncOpenAI(api_key=api_key, timeout=25.0)

    async def analyze_transcript(
        self,
        transcript: List[Dict[str, Any]],
        persona_name: str,
        persona_disc_type: str,
        extra_context: str = "",
    ) -> Dict[str, Any]:
        """
        Analyze a conversation transcript and generate scores.
        """
        formatted_transcript = self._format_transcript(transcript)
        basic_metrics = self._calculate_basic_metrics(transcript)

        if len(formatted_transcript) > _LONG_TRANSCRIPT_CHARS:
            return await self._analyze_long_transcript(
                formatted_transcript=formatted_transcript,
                basic_metrics=basic_metrics,
                persona_name=persona_name,
                persona_disc_type=persona_disc_type,
                extra_context=extra_context,
            )

        extra = (extra_context or "").strip()
        extra_block = f"\n\nCall context & grading brief:\n{extra}\n" if extra else ""

        analysis_prompt = f"""Persona: {persona_name} ({persona_disc_type} type - {'Dominant' if persona_disc_type == 'D' else 'Influential' if persona_disc_type == 'I' else 'Steady' if persona_disc_type == 'S' else 'Conscientious'})

Talk Time: User {basic_metrics['user_word_count']} words, AI {basic_metrics['ai_word_count']} words
Turn Count: {basic_metrics['turn_count']} exchanges
Duration: {basic_metrics.get('duration_seconds', 0)} seconds
{extra_block}
Transcript:
{formatted_transcript}

Grade strictly on what actually happened in this transcript. Remember:
- If NO real objection was raised by the buyer, return objections.total_raised = 0, objections.details = [], and scores.objection_handling = null.
- Quote exact rep lines in strengths, improvements, and user_turn_coaching so the rep learns concretely what went wrong and what to say instead."""

        try:
            response = await self.client.chat.completions.create(
                model=_SCORING_MODEL,
                temperature=0.2,
                messages=[
                    {"role": "system", "content": self.SCORING_PROMPT},
                    {"role": "user", "content": analysis_prompt},
                ],
                response_format={"type": "json_object"},
            )

            result = json.loads(response.choices[0].message.content)
            _finalize_transcript_analysis(result, basic_metrics, transcript=transcript)
            result["_from_api"] = True

            return humanize_scoring_payload(result)

        except Exception as e:
            print(f"[TranscriptAnalyzer] OpenAI analysis failed, using fallback scores: {e!r}")
            fallback = self._generate_fallback_scores(basic_metrics)
            fallback["_from_api"] = False
            return humanize_scoring_payload(fallback)

    async def _analyze_long_transcript(
        self,
        *,
        formatted_transcript: str,
        basic_metrics: Dict[str, int],
        persona_name: str,
        persona_disc_type: str,
        extra_context: str,
    ) -> Dict[str, Any]:
        """Read a long call in order, then score it with the same report shape."""
        slices = _split_transcript_text(formatted_transcript, _SLICE_CHARS)
        notes: list[str] = []
        for index, chunk in enumerate(slices, start=1):
            try:
                response = await self.client.chat.completions.create(
                    model=_SCORING_MODEL,
                    temperature=0.2,
                    response_format={"type": "json_object"},
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                "You are reading one slice of a sales call, in order. "
                                "Do not score the whole call. Capture what actually happened. "
                                "Quote the sales rep verbatim. Return JSON with keys "
                                "rep_quotes (array of strings), buyer_points (array of strings), "
                                "objections (array of {objection, rep_response, overcome}), "
                                "what_worked (array), what_hurt (array)."
                            ),
                        },
                        {
                            "role": "user",
                            "content": f"Slice {index} of {len(slices)}.\n\n{chunk}",
                        },
                    ],
                )
                notes.append(response.choices[0].message.content or "{}")
            except Exception as exc:
                print(f"[TranscriptAnalyzer] slice {index} failed: {exc!r}")
                notes.append(chunk[:4000])

        extra = (extra_context or "").strip()
        extra_block = f"\n\nCall context & grading brief:\n{extra}\n" if extra else ""
        joined_notes = "\n\n".join(
            f"--- Slice {i} ---\n{note}" for i, note in enumerate(notes, start=1)
        )
        analysis_prompt = f"""Persona: {persona_name} ({persona_disc_type})

Talk Time: User {basic_metrics['user_word_count']} words, AI {basic_metrics['ai_word_count']} words
Turn Count: {basic_metrics['turn_count']} exchanges
{extra_block}
The full call was read in {len(slices)} ordered slices. Use every slice. Do not invent lines.

Slice notes:
{joined_notes}

Grade strictly on what actually happened. If zero objections occurred, set scores.objection_handling = null and objections.details = []."""
        try:
            response = await self.client.chat.completions.create(
                model=_SCORING_MODEL,
                temperature=0.2,
                messages=[
                    {"role": "system", "content": self.SCORING_PROMPT},
                    {"role": "user", "content": analysis_prompt},
                ],
                response_format={"type": "json_object"},
            )
            result = json.loads(response.choices[0].message.content)
            _finalize_transcript_analysis(result, basic_metrics)
            result["_from_api"] = True
            return humanize_scoring_payload(result)
        except Exception as exc:
            print(f"[TranscriptAnalyzer] long-call scoring failed, using fallback: {exc!r}")
            fallback = self._generate_fallback_scores(basic_metrics)
            fallback["_from_api"] = False
            return humanize_scoring_payload(fallback)

    def _format_transcript(self, transcript: List[Dict[str, Any]]) -> str:
        lines = []
        for entry in transcript:
            role = entry.get("role", "unknown")
            content = entry.get("content", "")
            speaker = "Sales Rep" if role == "user" else "Buyer"
            lines.append(f"{speaker}: {content}")
        return "\n\n".join(lines)

    def _calculate_basic_metrics(self, transcript: List[Dict[str, Any]]) -> Dict[str, int]:
        user_words = 0
        ai_words = 0
        turn_count = len(transcript)

        for entry in transcript:
            role = entry.get("role", "")
            content = entry.get("content", "")
            word_count = len(content.split())
            if role == "user":
                user_words += word_count
            elif role == "assistant":
                ai_words += word_count

        return {
            "user_word_count": user_words,
            "ai_word_count": ai_words,
            "turn_count": turn_count,
            "total_words": user_words + ai_words,
        }

    def _generate_fallback_scores(self, basic_metrics: Dict[str, int]) -> Dict[str, Any]:
        print(
            "[TranscriptAnalyzer] Returning FALLBACK (mocked) scores - transcript analysis API failed. "
            "Check model name and API key if you expect real scores."
        )
        total_words = basic_metrics["total_words"]
        user_words = basic_metrics["user_word_count"]

        user_ratio = (user_words / total_words * 100) if total_words > 0 else 50
        ratio_score = max(0.0, min(100.0, 100.0 - abs(user_ratio - 40.0) * 2.0))
        engagement_score = min(100.0, 35.0 + min(65.0, float(total_words) / 25.0))
        tonality = engagement_score * 0.9
        pacing = engagement_score * 0.85
        overall = compute_weighted_overall(
            tonality=tonality,
            pacing=pacing,
            talk_listen_ratio=ratio_score,
            objection_handling=None,
        )

        return {
            "scores": sanitize_score_dict(
                {
                    "tonality": tonality,
                    "pacing": pacing,
                    "objection_handling": None,
                    "talk_listen_ratio": float(ratio_score),
                    "overall": overall,
                },
                allow_none_keys=frozenset({"objection_handling"}),
            ),
            "objections": {"total_raised": 0, "total_overcome": 0, "details": []},
            "strengths": [
                "You completed the practice call",
                f'You kept the conversation going across {basic_metrics["turn_count"]} turns',
            ],
            "improvements": [
                "Run another round and ask open-ended discovery questions before pitching",
            ],
            "next_steps": [
                "Try the same scenario again and lead with two discovery questions before you pitch",
            ],
            "metrics": {
                **basic_metrics,
                "objection_handling_applicable": False,
                "user_turn_coaching": [],
            },
        }


def _finalize_transcript_analysis(
    result: Dict[str, Any],
    basic_metrics: Dict[str, int],
    *,
    transcript: List[Dict[str, Any]] | None = None,
) -> None:
    """Enforce strict evidence-gated objection scoring and deterministic weighted overall."""
    from app.features.scoring.normalization import (
        compute_weighted_overall,
        normalize_objections,
        objection_handling_from_details,
        sanitize_score_dict,
    )

    objections = normalize_objections(result.get("objections"))
    result["objections"] = objections

    scores = result.get("scores") if isinstance(result.get("scores"), dict) else {}
    scores = sanitize_score_dict(scores, allow_none_keys=frozenset({"objection_handling"}))

    total_raised = int(objections.get("total_raised") or 0)
    total_overcome = int(objections.get("total_overcome") or 0)
    objection_applicable = total_raised > 0

    if not objection_applicable:
        # Strict: do NOT award or deduct objection points when no objections occurred.
        scores["objection_handling"] = None
    else:
        raw_obj = scores.get("objection_handling")
        derived = objection_handling_from_details(objections)
        if raw_obj is None:
            raw_obj = derived if derived is not None else 15.0
        # Enforce strict consistency between actual outcomes and numeric score:
        if total_overcome == 0:
            raw_obj = min(float(raw_obj), 30.0)
        else:
            if derived is not None and float(raw_obj) < 25.0:
                raw_obj = derived
            if total_overcome < total_raised:
                ratio = total_overcome / total_raised
                strict_cap = round(45.0 + 50.0 * ratio, 1)
                raw_obj = min(float(raw_obj), strict_cap)
        scores["objection_handling"] = max(0.0, min(100.0, round(float(raw_obj), 1)))

    # Deterministic overall strictly computed from the active dimensions.
    scores["overall"] = compute_weighted_overall(
        tonality=float(scores.get("tonality") or 50.0),
        pacing=float(scores.get("pacing") or 50.0),
        talk_listen_ratio=float(scores.get("talk_listen_ratio") or 50.0),
        objection_handling=scores.get("objection_handling"),
    )

    result["scores"] = scores
    metrics = dict(basic_metrics)
    metrics["objection_handling_applicable"] = objection_applicable
    result["metrics"] = metrics
    _attach_call_story(result, transcript=transcript)


def _attach_call_story(
    result: Dict[str, Any], *, transcript: List[Dict[str, Any]] | None = None
) -> None:
    """Keep the call narrative and the lines the rep should have spoken."""
    metrics = result.setdefault("metrics", {})
    story = str(result.get("what_happened") or "").strip()
    if story:
        metrics["what_happened"] = story[:2000]
    coaching_turns = result.get("user_turn_coaching")
    cleaned = []
    if isinstance(coaching_turns, list):
        for item in coaching_turns[:12]:
            if not isinstance(item, dict):
                continue
            said = str(item.get("user_said") or item.get("they_said") or "").strip()
            wrong = str(item.get("what_was_wrong") or item.get("issue") or "").strip()
            better = str(
                item.get("better_approach")
                or item.get("should_have_said")
                or item.get("coaching")
                or ""
            ).strip()
            if said and (wrong or better):
                cleaned.append(
                    {
                        "user_said": said[:500],
                        "what_was_wrong": wrong[:600]
                        or "This moment did not move the call forward.",
                        "better_approach": better[:600]
                        or "Say the point in one clear sentence tied to why you called.",
                    }
                )

    # Guarantee "What went wrong" always surfaces when improvements exist even if the model left user_turn_coaching empty.
    if not cleaned and transcript:
        user_lines = [
            str(e.get("content") or "").strip()
            for e in transcript
            if str(e.get("role") or "") == "user" and str(e.get("content") or "").strip()
        ]
        improvements = result.get("improvements") or []
        if user_lines and improvements:
            cleaned.append(
                {
                    "user_said": user_lines[0][:500],
                    "what_was_wrong": str(improvements[0])[:600],
                    "better_approach": (
                        str(improvements[1])[:600]
                        if len(improvements) > 1
                        else "Lead with a short, specific discovery question before pitching."
                    ),
                }
            )

    if cleaned:
        metrics["user_turn_coaching"] = cleaned


def _split_transcript_text(text: str, size: int) -> list[str]:
    if len(text) <= size:
        return [text]
    parts: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + size)
        if end < len(text):
            break_at = text.rfind("\n\n", start, end)
            if break_at > start + size // 3:
                end = break_at
        piece = text[start:end].strip()
        if piece:
            parts.append(piece)
        start = max(end, start + 1)
    return parts or [text]
