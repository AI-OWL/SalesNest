"""Short post-call read for the public practice line.

Same dimensions Training Hub scores — tonality, pacing, objections, talk/listen —
with a lighter write-up so the landing page can show the shape of the debrief.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import HTTPException

_SCORE_KEYS = ("tonality", "pacing", "objection_handling", "talk_listen_ratio")
_MIN_REP_WORDS = 6

_PROMPT = """You score a short sales practice call the same way a sales coach scores a training call.
User lines are the sales rep. Assistant lines are the buyer.

Return JSON only:
{
  "scores": {
    "tonality": 72,
    "pacing": 68,
    "objection_handling": 61,
    "talk_listen_ratio": 70,
    "overall": 68
  },
  "strengths": ["Opened with a clear reason for the call.", "Asked what was getting in the way."],
  "improvements": ["Name the buyer's concern before pitching.", "Leave room for them to answer."],
  "what_happened": "The rep opened with a reason for the call. The buyer pushed back, and the rep answered before asking what would need to be true.",
  "coaching": {
    "user_said": "We are the best option on price.",
    "better_approach": "Price is part of it. What would this need to do for the number to make sense?"
  }
}

Rules:
- Score the rep from 0 to 100. overall is your judgment of the call, not a formula you have to show.
- strengths and improvements: exactly 2 each. One short sentence. Plain language. No dimension labels.
- what_happened: one or two sentences, in order. Quote only short phrases that appear in the transcript.
- coaching.user_said must be copied from a rep line. better_approach is the line to say instead, ready to speak.
- If the rep barely spoke, set coaching to null.
- Do not invent events or lines.
"""


def rep_word_count(history: list[dict[str, str]]) -> int:
    words = 0
    for turn in history:
        if turn.get("role") != "user":
            continue
        words += len((turn.get("content") or "").split())
    return words


def prepare_transcript(opening: str, history: list[dict[str, str]]) -> list[dict[str, str]]:
    """Buyer greeting first, then the lines the visitor actually exchanged."""
    lines: list[dict[str, str]] = []
    greeting = (opening or "").strip()
    if greeting:
        lines.append({"role": "assistant", "content": greeting[:800]})
    for turn in history[-24:]:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role not in ("user", "assistant") or not content:
            continue
        if lines and lines[-1]["role"] == role and lines[-1]["content"] == content[:800]:
            continue
        lines.append({"role": role, "content": content[:800]})
    if lines and lines[0]["role"] == "assistant" and greeting and lines[0]["content"] == greeting[:800]:
        # Drop a duplicate greeting if the client already stored the opening.
        rest = lines[1:]
        if rest and rest[0]["role"] == "assistant" and rest[0]["content"] == greeting[:800]:
            lines = [lines[0], *rest[1:]]
    return lines


def assert_gradable(history: list[dict[str, str]]) -> None:
    if rep_word_count(history) < _MIN_REP_WORDS:
        raise HTTPException(
            status_code=422,
            detail="This call was too short to grade. Say a bit more next time.",
        )


def _clamp_score(value: Any) -> int:
    try:
        number = int(round(float(value)))
    except (TypeError, ValueError):
        return 0
    return max(0, min(100, number))


def _clean_lines(value: Any, limit: int = 2) -> list[str]:
    if not isinstance(value, list):
        return []
    lines: list[str] = []
    for item in value:
        text = " ".join(str(item or "").split())
        if not text:
            continue
        lines.append(text[:180])
        if len(lines) >= limit:
            break
    return lines


def _quote_matches(quote: str, history: list[dict[str, str]]) -> bool:
    needle = " ".join(quote.lower().split())
    if len(needle) < 8:
        return False
    spoken = " ".join(
        " ".join((turn.get("content") or "").lower().split())
        for turn in history
        if turn.get("role") == "user"
    )
    return needle in spoken or needle[:48] in spoken


def normalize_analysis(payload: Any, history: list[dict[str, str]]) -> dict[str, Any]:
    raw = payload if isinstance(payload, dict) else {}
    scores_in = raw.get("scores") if isinstance(raw.get("scores"), dict) else {}
    scores = {key: _clamp_score(scores_in.get(key)) for key in _SCORE_KEYS}
    overall = scores_in.get("overall")
    if overall is None:
        scores["overall"] = round(sum(scores.values()) / len(_SCORE_KEYS))
    else:
        scores["overall"] = _clamp_score(overall)

    story = " ".join(str(raw.get("what_happened") or "").split())[:320]
    coaching = None
    coach = raw.get("coaching")
    if isinstance(coach, dict):
        said = " ".join(str(coach.get("user_said") or "").split())[:220]
        better = " ".join(str(coach.get("better_approach") or "").split())[:220]
        if said and better and _quote_matches(said, history):
            coaching = {"user_said": said, "better_approach": better}

    return {
        "scores": scores,
        "strengths": _clean_lines(raw.get("strengths")),
        "improvements": _clean_lines(raw.get("improvements")),
        "what_happened": story,
        "coaching": coaching,
    }


def _format_transcript(buyer_name: str, lines: list[dict[str, str]]) -> str:
    blocks: list[str] = []
    for turn in lines:
        speaker = "Rep" if turn["role"] == "user" else buyer_name or "Buyer"
        blocks.append(f"{speaker}: {turn['content']}")
    return "\n".join(blocks)


async def analyze_practice_call(
    *,
    buyer_name: str,
    opening: str,
    history: list[dict[str, str]],
) -> dict[str, Any]:
    """Score one verified landing call. Raises HTTPException on a short call or model failure."""
    lines = prepare_transcript(opening, history)
    assert_gradable(lines)
    from app.config import settings

    api_key = (getattr(settings, "OPENAI_API_KEY", None) or "").strip()
    if not api_key or api_key in ("your_openai_key_here",):
        raise HTTPException(status_code=503, detail="Call analysis is unavailable right now.")

    import httpx

    try:
        async with httpx.AsyncClient(timeout=40.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "gpt-4o-mini",
                    "temperature": 0.2,
                    "max_tokens": 500,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": _PROMPT},
                        {
                            "role": "user",
                            "content": (
                                f"Buyer: {buyer_name or 'Buyer'}\n\n"
                                f"Transcript:\n{_format_transcript(buyer_name, lines)}"
                            ),
                        },
                    ],
                },
            )
            response.raise_for_status()
            content = (
                (((response.json() or {}).get("choices") or [{}])[0].get("message") or {}).get(
                    "content"
                )
                or ""
            )
            parsed = json.loads(content)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail="Could not read this call. Try the analysis again.",
        ) from exc

    return normalize_analysis(parsed, lines)
