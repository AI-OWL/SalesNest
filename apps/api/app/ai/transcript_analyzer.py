"""
Transcript Analyzer

Uses OpenAI to analyze sales conversation transcripts and generate performance scores.
Evaluates: tonality, pacing, objection handling, talk/listen ratio.
"""

import json
from typing import Any, Dict, List

from openai import AsyncOpenAI

from app.features.scoring.normalization import sanitize_score_dict
from app.lib.human_copy import humanize_scoring_payload
from app.prompts.coach_voice import COACH_VOICE_RULES


class TranscriptAnalyzer:
    """
    Analyzes sales training transcripts using OpenAI.

    Generates detailed performance scores across multiple dimensions.
    """

    SCORING_PROMPT = (
        """You are a top-performing sales rep with 20+ years in the field, now coaching a junior rep. You analyze training conversations between a sales rep and a buyer persona.

"""
        + COACH_VOICE_RULES
        + """

Analyze the transcript and provide scores (0-100) for these dimensions:

1. **Tonality & Confidence** (0-100)
   - Voice confidence and assertiveness
   - Professional yet personable tone
   - Energy level and enthusiasm
   - Ability to build rapport

2. **Pacing & Energy** (0-100)
   - Appropriate conversation speed
   - Natural pauses and listening
   - Energy matching the buyer's style
   - Engagement throughout the call

3. **Objection Handling** (0-100)
   - How well they addressed concerns
   - Empathy before responding
   - Turning objections into opportunities
   - Not being defensive
   IMPORTANT: Carefully identify EVERY objection the buyer raised. An objection is any concern, pushback, hesitation, or reason not to buy. Count them all.

4. **Talk/Listen Ratio** (0-100)
   - Appropriate balance (ideal: 40% talk, 60% listen)
   - Asking discovery questions
   - Not dominating the conversation
   - Active listening signals

Also provide:
- **Overall Score**: Weighted average (0-100)
- **Key Strengths**: 2-3 things they did well
- **Areas for Improvement**: 2-3 specific things to work on
- **Next Steps**: 1–2 recommendations to start another practice call with the Hatch voice bot, naming the exact skills from their gaps to focus on (e.g. objection handling, discovery questions). Do NOT suggest pen-and-paper exercises, offline script writing, or reviewing without practicing live with the bot.
- **User line coaching** (`user_turn_coaching`): For **each** substantive **user** (sales rep) turn in the transcript (up to **8** entries), provide coaching. Prioritize turns that are unclear, pushy, weak on discovery, or miss rapport. `user_said` must be an **exact or near-verbatim quote** from the transcript (do not invent lines). For each: `what_was_wrong` (one short sentence — what hurt the call at that moment) and `better_approach` (one or two sentences the rep can say next time; conversational, not corporate). If the rep only had one short turn, still coach it unless it is already excellent. If there were zero user turns, return [].
- **Objection Analysis**: For EACH objection raised by the buyer, provide:
  - The objection itself (what they said)
  - Whether it was overcome (true/false)
  - How the rep responded
  - A better way they could have responded (if not overcome well)

Respond in JSON format only:
{
  "scores": {
    "tonality": 85,
    "pacing": 90,
    "objection_handling": 75,
    "talk_listen_ratio": 80,
    "overall": 82
  },
  "objections": {
    "total_raised": 3,
    "total_overcome": 2,
    "details": [
      {
        "objection": "I don't have the budget for this right now",
        "overcome": true,
        "rep_response": "I understand budget is a concern. Let me show you the ROI...",
        "better_response": null
      },
      {
        "objection": "We're already working with a competitor",
        "overcome": false,
        "rep_response": "Oh, okay...",
        "better_response": "That's great that you're already investing in this area. What made you choose them? I'd love to understand what's working and what might be missing..."
      }
    ]
  },
  "strengths": ["Great rapport building", "Strong opening"],
  "improvements": ["Listen more", "Address price objection directly"],
  "next_steps": ["Practice handling budget concerns", "Try the '3 questions' technique"],
  "user_turn_coaching": [
    {
      "user_said": "Hey, how are you interested?",
      "what_was_wrong": "The question is confusing and does not establish who you are or why you are calling.",
      "better_approach": "Hi, this is Alex with Metro Realty — I'm following up on your inquiry about the Oak Lane listing. Do you have two minutes?"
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
        self.client = AsyncOpenAI(api_key=api_key)

    async def analyze_transcript(
        self,
        transcript: List[Dict[str, Any]],
        persona_name: str,
        persona_disc_type: str,
        extra_context: str = "",
    ) -> Dict[str, Any]:
        """
        Analyze a conversation transcript and generate scores.

        Args:
            transcript: List of transcript entries with role and content
            persona_name: Name of the AI persona
            persona_disc_type: DISC type of the persona

        Returns:
            Dict with scores, strengths, improvements, next_steps
        """
        # Format transcript for analysis
        formatted_transcript = self._format_transcript(transcript)

        # Calculate basic metrics
        basic_metrics = self._calculate_basic_metrics(transcript)

        extra = (extra_context or "").strip()
        extra_block = f"\n\nModule / situation grading brief:\n{extra}\n" if extra else ""

        # Build analysis prompt
        analysis_prompt = f"""Persona: {persona_name} ({persona_disc_type} type - {'Dominant' if persona_disc_type == 'D' else 'Influential' if persona_disc_type == 'I' else 'Steady' if persona_disc_type == 'S' else 'Conscientious'})

Talk Time: User {basic_metrics['user_word_count']} words, AI {basic_metrics['ai_word_count']} words
Turn Count: {basic_metrics['turn_count']} exchanges
Duration: {basic_metrics.get('duration_seconds', 0)} seconds
{extra_block}
Transcript:
{formatted_transcript}

Analyze this sales conversation and provide scores. If a module brief was provided, grade the rep against THAT situation, the skills they studied, and how they actually performed on the call — not a generic sales script."""

        try:
            # Call OpenAI for analysis
            response = await self.client.chat.completions.create(
                model="gpt-5-mini-2025-08-07",
                messages=[
                    {"role": "system", "content": self.SCORING_PROMPT},
                    {"role": "user", "content": analysis_prompt},
                ],
                response_format={"type": "json_object"},
            )

            # Parse response
            result = json.loads(response.choices[0].message.content)

            if isinstance(result.get("scores"), dict):
                result["scores"] = sanitize_score_dict(result["scores"])

            # Add basic metrics + per-turn coaching from model JSON
            result["metrics"] = dict(basic_metrics)
            coaching_turns = result.get("user_turn_coaching")
            if isinstance(coaching_turns, list):
                cleaned = []
                for item in coaching_turns[:8]:
                    if not isinstance(item, dict):
                        continue
                    us = str(item.get("user_said", "")).strip()
                    ww = str(item.get("what_was_wrong", item.get("issue", ""))).strip()
                    ba = str(item.get("better_approach", item.get("coaching", ""))).strip()
                    if us and (ww or ba):
                        cleaned.append(
                            {
                                "user_said": us[:500],
                                "what_was_wrong": (
                                    ww[:600]
                                    if ww
                                    else "This line could be clearer or more purposeful."
                                ),
                                "better_approach": (
                                    ba[:600]
                                    if ba
                                    else "Try a more direct, professional phrasing tied to the reason for the call."
                                ),
                            }
                        )
                if cleaned:
                    result["metrics"]["user_turn_coaching"] = cleaned
            result["_from_api"] = True  # Mark as real score (not fallback)

            return humanize_scoring_payload(result)

        except Exception as e:
            print(f"[TranscriptAnalyzer] OpenAI analysis failed, using fallback scores: {e!r}")
            # Return fallback scores so the session still gets a result
            fallback = self._generate_fallback_scores(basic_metrics)
            fallback["_from_api"] = False
            return humanize_scoring_payload(fallback)

    def _format_transcript(self, transcript: List[Dict[str, Any]]) -> str:
        """
        Format transcript entries into readable text.

        Args:
            transcript: List of transcript entries

        Returns:
            Formatted transcript string
        """
        lines = []

        for entry in transcript:
            role = entry.get("role", "unknown")
            content = entry.get("content", "")

            # Clean up role names
            speaker = "Sales Rep" if role == "user" else "Buyer"

            lines.append(f"{speaker}: {content}")

        return "\n\n".join(lines)

    def _calculate_basic_metrics(self, transcript: List[Dict[str, Any]]) -> Dict[str, int]:
        """
        Calculate basic conversation metrics.

        Args:
            transcript: List of transcript entries

        Returns:
            Dict with word counts and turn counts
        """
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
        """
        Generate fallback scores if OpenAI analysis fails.
        Caller can check result.get("_from_api") to know if scores are real or fallback.

        Args:
            basic_metrics: Basic conversation metrics

        Returns:
            Dict with estimated scores
        """
        print(
            "[TranscriptAnalyzer] Returning FALLBACK (mocked) scores - transcript analysis API failed. "
            "Check model name and API key if you expect real scores."
        )
        # Simple heuristic-based scoring
        total_words = basic_metrics["total_words"]
        user_words = basic_metrics["user_word_count"]
        ai_words = basic_metrics["ai_word_count"]

        # Talk/listen ratio score (ideal is 40/60)
        user_ratio = (user_words / total_words * 100) if total_words > 0 else 50
        ratio_score = 100 - abs(user_ratio - 40) * 2  # Penalty for deviation from 40%
        ratio_score = max(0, min(100, ratio_score))

        # Bounded engagement proxy (never let raw word counts become unbounded scores)
        engagement_score = min(100.0, 35.0 + min(65.0, float(total_words) / 25.0))

        return {
            "scores": sanitize_score_dict(
                {
                    "tonality": engagement_score * 0.9,
                    "pacing": engagement_score * 0.85,
                    "objection_handling": 70.0,
                    "talk_listen_ratio": float(ratio_score),
                    "overall": (
                        engagement_score * 0.9 + engagement_score * 0.85 + 70.0 + float(ratio_score)
                    )
                    / 4.0,
                }
            ),
            "strengths": [
                "You finished the practice call",
                f'You kept the conversation going with {basic_metrics["turn_count"]} back and forths',
            ],
            "improvements": [
                "Run another round and stretch the conversation a bit longer",
                "Work on handling pushback when the buyer hesitates",
            ],
            "next_steps": [
                "Jump back in with Hatch and practice handling budget concerns out loud",
                "Try the same scenario again and lead with two discovery questions before you pitch",
            ],
            "metrics": {
                **basic_metrics,
                "user_turn_coaching": [],
            },  # list of {user_said, what_was_wrong, better_approach}
        }
