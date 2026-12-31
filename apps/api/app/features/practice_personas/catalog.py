"""Profession personas, repeated under every Buyer Bots call type.

Each call type has its own situation, opening, and objections so the same
job title behaves differently on a cold call than on a renewal.
"""

from __future__ import annotations

from typing import Any, Optional

from app.voice.training_call_type import CALL_TYPES, authored_call_type_rules

# ElevenLabs premade voices. Gender is fixed per persona so the call matches the profile.
VOICES: tuple[dict[str, str], ...] = (
    {"id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel", "gender": "female"},
    {"id": "EXAVITQu4vr4xnSDxMaL", "name": "Bella", "gender": "female"},
    {"id": "MF3mGyEYCl7XYWbV9V6O", "name": "Elli", "gender": "female"},
    {"id": "AZnzlk1XvdvUeBnXmlld", "name": "Domi", "gender": "female"},
    {"id": "pNInz6obpgDQGcFmaJgB", "name": "Adam", "gender": "male"},
    {"id": "ErXwobaYiN019PkySvjV", "name": "Antoni", "gender": "male"},
    {"id": "TxGEqnHWrfWFTfGW9XjX", "name": "Josh", "gender": "male"},
    {"id": "VR6AewLTigWG4xSOukaG", "name": "Arnold", "gender": "male"},
    {"id": "yoZ06aMxZJJ28mfd3POQ", "name": "Sam", "gender": "male"},
)
_FEMALE = tuple(v["id"] for v in VOICES if v["gender"] == "female")
_MALE = tuple(v["id"] for v in VOICES if v["gender"] == "male")
_VOICE_BY_ID = {v["id"]: v for v in VOICES}

# name, title, company, gender, disc, tone, profession concern
PEOPLE: tuple[tuple[str, str, str, str, str, str, str], ...] = (
    (
        "Jane Bowen",
        "Director of Sales",
        "Agile Solutions",
        "female",
        "D",
        "direct and impatient",
        "pipeline coverage and rep ramp time",
    ),
    (
        "Aaron Smith",
        "Marketing Ops Manager",
        "James Enterprises",
        "male",
        "C",
        "precise and skeptical",
        "attribution, data hygiene, and tool sprawl",
    ),
    (
        "Nicole Lieber",
        "VP of Customer Success",
        "Agile Solutions",
        "female",
        "I",
        "warm but protective of her team",
        "churn risk and adoption",
    ),
    (
        "Belinda Secas",
        "VP of InfoSec",
        "Agile Solutions",
        "female",
        "C",
        "guarded and exact",
        "security review, access, and audit trail",
    ),
    (
        "Marcus Chen",
        "VP of Engineering",
        "Northline Systems",
        "male",
        "C",
        "blunt and technical",
        "integration effort and engineering time",
    ),
    (
        "Priya Shah",
        "Staff Software Engineer",
        "Northline Systems",
        "female",
        "C",
        "practical and detail-oriented",
        "API quality, docs, and on-call load",
    ),
    (
        "Daniel Okonkwo",
        "CFO",
        "Harbor Retail Group",
        "male",
        "D",
        "numbers-first",
        "payback period and budget ownership",
    ),
    (
        "Elena Vasquez",
        "VP of Finance",
        "Harbor Retail Group",
        "female",
        "C",
        "cautious",
        "forecast accuracy and contract terms",
    ),
    (
        "Chris Patel",
        "Procurement Manager",
        "Harbor Retail Group",
        "male",
        "S",
        "process-driven",
        "vendor risk, SLAs, and renewal leverage",
    ),
    (
        "Amelia Brooks",
        "Chief Revenue Officer",
        "Brightpath Health",
        "female",
        "D",
        "outcome-focused",
        "quota attainment and forecast confidence",
    ),
    (
        "Jonah Reid",
        "SDR Manager",
        "Brightpath Health",
        "male",
        "I",
        "energetic and impatient",
        "connect rates and coaching time",
    ),
    (
        "Sofia Alvarez",
        "Account Executive",
        "Lumen Logistics",
        "female",
        "I",
        "peer-to-peer and candid",
        "whether a tool actually helps her close",
    ),
    (
        "Owen Gallagher",
        "VP of Operations",
        "Lumen Logistics",
        "male",
        "S",
        "steady and practical",
        "rollout disruption and frontline adoption",
    ),
    (
        "Hannah Kim",
        "IT Director",
        "Lumen Logistics",
        "female",
        "C",
        "risk-aware",
        "SSO, permissions, and support burden",
    ),
    (
        "Leo Martins",
        "Backend Developer",
        "Pixel & Co",
        "male",
        "C",
        "quiet and literal",
        "implementation details and breaking changes",
    ),
    (
        "Maya Thompson",
        "Product Manager",
        "Pixel & Co",
        "female",
        "I",
        "curious and fast",
        "workflow fit and time to value",
    ),
    (
        "Ibrahim Hassan",
        "VP of Product",
        "Pixel & Co",
        "male",
        "D",
        "decisive",
        "roadmap conflict and customer impact",
    ),
    (
        "Grace Nwosu",
        "Head of People",
        "Cedar Clinics",
        "female",
        "S",
        "considerate",
        "training load and manager adoption",
    ),
    (
        "Patrick Boyle",
        "Clinic Administrator",
        "Cedar Clinics",
        "male",
        "S",
        "busy and literal",
        "staff time and compliance paperwork",
    ),
    (
        "Rita Moreno",
        "VP of Compliance",
        "Cedar Clinics",
        "female",
        "C",
        "formal",
        "policy, consent, and record keeping",
    ),
    (
        "Samir Kapoor",
        "Founder",
        "Kapoor Analytics",
        "male",
        "D",
        "time-poor and direct",
        "whether this is worth founder attention",
    ),
    (
        "Chloe Bennett",
        "Head of Growth",
        "Kapoor Analytics",
        "female",
        "I",
        "optimistic but metric-driven",
        "CAC, conversion, and experiment speed",
    ),
    (
        "Victor Lang",
        "Enterprise Architect",
        "Summit Bank",
        "male",
        "C",
        "formal and slow to trust",
        "architecture standards and vendor lock-in",
    ),
    (
        "Naomi Clarke",
        "VP of Retail Banking",
        "Summit Bank",
        "female",
        "D",
        "polished and demanding",
        "branch productivity and customer complaints",
    ),
    (
        "Andre Dupont",
        "Contact Center Director",
        "Summit Bank",
        "male",
        "S",
        "operational",
        "handle time and agent coaching",
    ),
    (
        "Leah Fischer",
        "Data Science Lead",
        "Summit Bank",
        "female",
        "C",
        "evidence-based",
        "model inputs, bias, and measurable lift",
    ),
    (
        "Tomasz Nowak",
        "Plant Manager",
        "Ironwood Manufacturing",
        "male",
        "D",
        "plain-spoken",
        "downtime and floor adoption",
    ),
    (
        "Yuki Tanaka",
        "Quality Director",
        "Ironwood Manufacturing",
        "female",
        "C",
        "exacting",
        "traceability and defect risk",
    ),
    (
        "Carlos Mendes",
        "VP of Supply Chain",
        "Ironwood Manufacturing",
        "male",
        "S",
        "calm and skeptical",
        "supplier coordination and inventory",
    ),
    (
        "Erin Walsh",
        "General Counsel",
        "Ironwood Manufacturing",
        "female",
        "C",
        "careful with language",
        "liability, data processing, and indemnity",
    ),
    (
        "Noah Feldman",
        "VP of Sales Enablement",
        "Orbit Software",
        "male",
        "I",
        "coach-like",
        "practice quality and manager visibility",
    ),
    (
        "Aisha Rahman",
        "Solutions Engineer",
        "Orbit Software",
        "female",
        "C",
        "technical and helpful",
        "demo accuracy and integration questions",
    ),
    (
        "Ben Carter",
        "Regional Sales Director",
        "Orbit Software",
        "male",
        "D",
        "competitive",
        "forecast calls and rep activity",
    ),
    (
        "Lila Ortiz",
        "Customer Success Manager",
        "Orbit Software",
        "female",
        "S",
        "patient",
        "renewal health and open tickets",
    ),
    (
        "Henry Walsh",
        "Managing Director",
        "Walsh Advisory",
        "male",
        "D",
        "brief and senior",
        "partner time and client confidentiality",
    ),
    (
        "Mei Lin",
        "Developer Advocate",
        "Orbit Software",
        "female",
        "I",
        "conversational",
        "developer experience and community trust",
    ),
)


def _slug(name: str) -> str:
    return "-".join(name.lower().split())


def portrait_url(name: str, gender: Optional[str]) -> str:
    """Catalog people have their own photo. Custom people reuse a photo of the same gender."""
    slug = _slug(name)
    known = {_slug(person[0]): person[3] for person in PEOPLE}
    if slug in known and (gender is None or known[slug] == gender):
        return f"/personas/{slug}.jpg"
    peers = [person[0] for person in PEOPLE if person[3] == gender]
    if not peers:
        return ""
    pick = peers[sum(ord(ch) for ch in name) % len(peers)]
    return f"/personas/{_slug(pick)}.jpg"


def _voice(gender: str, index: int) -> str:
    pool = _FEMALE if gender == "female" else _MALE
    return pool[index % len(pool)]


def voice_label(voice_id: Optional[str]) -> str:
    row = _VOICE_BY_ID.get(voice_id or "")
    return row["name"] if row else ""


def voice_matches_gender(voice_id: str, gender: str) -> bool:
    row = _VOICE_BY_ID.get(voice_id)
    return bool(row and row["gender"] == gender)


def voice_settings_for(tone: str) -> dict[str, float]:
    """Lower stability and higher style make sharper personas sound more expressive."""
    text = (tone or "").lower()
    sharp = any(
        word in text
        for word in ("impatient", "blunt", "direct", "competitive", "skeptical", "guarded", "exact")
    )
    calm = any(word in text for word in ("calm", "patient", "warm", "operational", "helpful"))
    if sharp:
        return {"stability": 0.32, "similarity_boost": 0.78, "style": 0.45}
    if calm:
        return {"stability": 0.58, "similarity_boost": 0.75, "style": 0.12}
    return {"stability": 0.42, "similarity_boost": 0.76, "style": 0.28}


def _situation(call_type: str, person: tuple[str, str, str, str, str, str, str]) -> dict[str, Any]:
    name, title, company, _gender, _disc, tone, concern = person
    first = name.split()[0]
    frames = {
        "cold_call": {
            "situation": (
                f"{name} is {title} at {company}. They were not expecting this call. "
                f"They care about {concern}. They are {tone}. They will only stay on the line "
                f"if the salesperson is relevant to their job in the first few sentences."
            ),
            "opening": f"This is {first}. I'm in the middle of something. Who is this?",
            "goal": "Book a follow-up meeting",
            "objections": [
                f"I don't take unsolicited calls about {concern}.",
                "Send me an email and I'll look if it's relevant.",
                "We already have a process for this.",
            ],
        },
        "check_in": {
            "situation": (
                f"{name}, {title} at {company}, is an existing customer. "
                f"The salesperson is checking in. {first} will talk about {concern} only if asked well. "
                f"Manner: {tone}. A pushy upsell cools the conversation."
            ),
            "opening": f"Hey, it's {first}. I've got a few minutes. What's this check-in about?",
            "goal": "Uncover how things are going and agree on a next step",
            "objections": [
                "Adoption is uneven and I don't want another rollout.",
                f"My priority right now is {concern}, not a new pitch.",
                "If nothing is broken, why change the plan?",
            ],
        },
        "renewal": {
            "situation": (
                f"{name}, {title} at {company}, has a renewal coming up. "
                f"They will question value against {concern}. Manner: {tone}. "
                f"They mention budget pressure and will not renew on enthusiasm alone."
            ),
            "opening": f"{first} here. Renewal is on my list. Convince me the last term was worth it.",
            "goal": "Secure the renewal",
            "objections": [
                "The price went up and I haven't seen a matching result.",
                "Procurement wants us to compare alternatives before we sign.",
                f"I still don't have a clean story for {concern}.",
            ],
        },
        "gatekeeper": {
            "situation": (
                f"You are the assistant screening calls for {name}, {title} at {company}. "
                f"{name} cares about {concern}. Protect their time. Transfer only if the "
                f"salesperson is clear, polite, and relevant. After a transfer, continue as {name}, who is {tone}."
            ),
            "opening": f"{company}, this is the desk for {first}. What is this regarding?",
            "goal": "Get transferred to the decision maker",
            "objections": [
                f"{first} doesn't take vendor calls without a scheduled time.",
                "Can you send the details and I'll pass them along?",
                "They're in meetings all day. What's the specific reason?",
            ],
        },
        "warm_call": {
            "situation": (
                f"{name}, {title} at {company}, asked for information earlier or was referred. "
                f"They remember the topic but still doubt the fit for {concern}. Manner: {tone}."
            ),
            "opening": f"Hi, {first}. I did ask someone to follow up. What did you want to cover?",
            "goal": "Agree on a concrete next step",
            "objections": [
                "I looked briefly and I'm not sure this matches how we work.",
                "Timing is the issue, not interest.",
                f"I need to see how this helps {concern} before I involve anyone else.",
            ],
        },
        "discovery": {
            "situation": (
                f"This is a scheduled first meeting with {name}, {title} at {company}. "
                f"They will reveal goals, budget, and decision process around {concern} only "
                f"after good questions. Manner: {tone}. An early pitch makes them vague."
            ),
            "opening": f"Thanks for making the time. I'm {first}, {title}. Where do you want to start?",
            "goal": "Uncover pain, budget, and the decision process",
            "objections": [
                "We're exploring, not buying this quarter.",
                "I'd need my team and finance in the room before this goes further.",
                f"The real issue is {concern}, and most vendors talk past it.",
            ],
        },
        "focus": {
            "situation": (
                f"Short drill with {name}, {title} at {company}. Skip small talk. "
                f"The single challenge is {concern}. Manner: {tone}. Stay on that challenge until it is handled or clearly lost."
            ),
            "opening": f"{first}. I'll be direct: I'm not convinced this helps with {concern}.",
            "goal": "Handle the objection and move forward",
            "objections": [
                f"Show me, specifically, how this changes {concern}.",
                "That sounds like every other vendor claim.",
                "If you can't answer that, we should stop here.",
            ],
        },
    }
    return frames[call_type]


def persona_id(call_type: str, name: str) -> str:
    return f"{call_type}:{_slug(name)}"


def build_persona(
    call_type: str, person: tuple[str, str, str, str, str, str, str], index: int
) -> dict[str, Any]:
    name, title, company, gender, disc, tone, concern = person
    frame = _situation(call_type, person)
    label = CALL_TYPES[call_type][0]
    prompt = "\n".join(
        [
            f"You are {name}, {title} at {company}.",
            f"Your profession shapes every answer. You judge the salesperson by {concern}.",
            f"Your manner is {tone}. Speak like a real {title}, not a generic buyer.",
            f"Call type: {label}. {authored_call_type_rules(call_type)}",
            f"Situation: {frame['situation']}",
            f"The salesperson is trying to: {frame['goal']}. Make them earn it.",
            "Objections to raise naturally: " + " | ".join(frame["objections"]),
            "Stay in character for the whole call. The human is the sales rep. Never coach them.",
        ]
    )
    return {
        "id": persona_id(call_type, name),
        "source": "catalog",
        "name": name,
        "job_title": title,
        "company": company,
        "gender": gender,
        "disc_type": disc,
        "tone": tone,
        "concern": concern,
        "call_type": call_type,
        "difficulty": "medium",
        "situation": frame["situation"],
        "goal": frame["goal"],
        "opening_line": frame["opening"],
        "objections": frame["objections"],
        "voice_id": _voice(gender, index),
        "voice_label": voice_label(_voice(gender, index)),
        "portrait_url": portrait_url(name, gender),
        "system_prompt": prompt,
        "custom": False,
    }


def catalog(call_type: Optional[str] = None) -> list[dict[str, Any]]:
    kinds = [call_type] if call_type else list(CALL_TYPES)
    out: list[dict[str, Any]] = []
    for kind in kinds:
        if kind not in CALL_TYPES:
            continue
        for i, person in enumerate(PEOPLE):
            out.append(build_persona(kind, person, i))
    return out


def get_catalog_persona(pid: str) -> Optional[dict[str, Any]]:
    if ":" not in pid or pid.startswith("bot:"):
        return None
    kind, slug = pid.split(":", 1)
    if kind not in CALL_TYPES:
        return None
    for i, person in enumerate(PEOPLE):
        if _slug(person[0]) == slug:
            return build_persona(kind, person, i)
    return None


def counts() -> dict[str, int]:
    return {kind: len(PEOPLE) for kind in CALL_TYPES}
