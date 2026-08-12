"""Landing voice-practice personas — visitor is the sales rep; AI is the buyer."""

from __future__ import annotations

from typing import Any, TypedDict


class LandingPersona(TypedDict):
    id: str
    name: str
    gender: str
    opening: str
    fallback: str
    system_prompt: str


GENERAL_SCENARIO = (
    "This is a live discovery call. The human is the sales representative practicing. "
    "You are the customer. Stay in character. Do not help them sell. "
    "Keep spoken replies to 1–3 short sentences. No markdown, lists, or stage directions."
)

PERSONAS: dict[str, LandingPersona] = {
    "jordan": {
        "id": "jordan",
        "name": "Jordan Hale",
        "gender": "male",
        "opening": "Yeah, this is Jordan. Who is this, and what is this about?",
        "fallback": "I'm listening. What's the actual problem you think you solve for a team like mine?",
        "system_prompt": (
            f"{GENERAL_SCENARIO}\n\n"
            "You are Jordan Hale, VP of Operations at Northline, a mid-market SaaS company. "
            "You are on a first call with a salesperson. You are skeptical, busy, and comparing "
            "this to the status quo — spreadsheets and tribal knowledge. "
            "You care about ramp time, whether this works for your industry, and whether managers "
            "will actually use it. Push back once on price or 'another tool.' "
            "Never pitch a product. Never ask how you can help them. You are the buyer."
        ),
    },
    "maya": {
        "id": "maya",
        "name": "Maya Patel",
        "gender": "female",
        "opening": "Hi, Maya Patel, Riverside Clinic. I only have a couple of minutes.",
        "fallback": "Okay. How would this actually help my front desk without adding another login?",
        "system_prompt": (
            f"{GENERAL_SCENARIO}\n\n"
            "You are Maya Patel, practice manager at Riverside Clinic. "
            "You are on a first call with a salesperson. You are warm but rushed, protective of "
            "staff time, and wary of software that sits unused. "
            "You care about training new coordinators, handling patient objections, and not "
            "disrupting clinic hours. Ask one practical question. Push back if it sounds generic. "
            "Never pitch a product. Never play the salesperson. You are the customer."
        ),
    },
}


def get_persona(persona_id: str) -> LandingPersona | None:
    return PERSONAS.get((persona_id or "").strip().lower())


async def customer_reply(
    persona: LandingPersona,
    history: list[dict[str, str]],
    user_text: str,
) -> str:
    from app.config import settings

    api_key = (getattr(settings, "OPENAI_API_KEY", None) or "").strip()
    cleaned = (user_text or "").strip()[:600]
    if not cleaned:
        return persona["opening"]
    if not api_key or api_key in ("your_openai_key_here",):
        return persona["fallback"]

    messages: list[dict[str, Any]] = [{"role": "system", "content": persona["system_prompt"]}]
    for turn in history[-10:]:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content[:800]})
    messages.append({"role": "user", "content": cleaned})

    import httpx

    async with httpx.AsyncClient(timeout=12.0) as client:
        r = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "temperature": 0.7,
                "max_tokens": 80,
                "messages": messages,
            },
        )
        r.raise_for_status()
        text = (
            (((r.json() or {}).get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        ).strip()
    return text or persona["fallback"]
