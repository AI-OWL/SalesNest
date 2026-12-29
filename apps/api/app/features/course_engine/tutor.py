"""Grounded lesson tutor. Answers only from course facts, with follow-up questions."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.core.config import settings
from app.features.hatch_ai.llm import openai_chat_json_sync

logger = logging.getLogger(__name__)

MODULE_TITLES = [
    "Product Overview & Positioning",
    "Exterior Design & Walkaround",
    "Powertrains & Performance",
    "Interior, Comfort & Space",
    "Technology & Connectivity",
    "Safety & Honda Sensing",
    "Trim Walk-Up & Pricing",
    "Competitive Landscape",
    "Handling Customer Objections",
    "Demo Flow, Numbers, EMI & Closing",
]

STEP_LABELS = [
    "Lesson Content",
    "Talk Track",
    "Interactive Lab",
    "Knowledge Check",
    "Role Play",
]

ACCORD_FACTS = [
    "2026 Honda Accord starting MSRP is $28,395 for LX, excluding $1,195 destination.",
    "2026 LX and SE get a 9-inch touchscreen. 2025 LX and SE used a 7-inch screen. Hybrids stay on the 12.3-inch screen.",
    "Wireless Apple CarPlay and wireless Android Auto are standard on every 2026 Accord.",
    "The wireless phone charger is standard on 2026, including LX and SE. 2025 limited Qi to hybrid trims.",
    "2026 SE uses 19-inch Berlina Black wheels with a machined face. 2025 SE used 17-inch wheels.",
    "2026 SE EPA is 28/36/31. LX stays 29/37/32.",
    "LX and SE use a 1.5-liter turbo, 192 hp and 192 lb-ft, with a CVT.",
    "Sport Hybrid and above use a 2.0-liter hybrid, 204 hp combined and 247 lb-ft motor torque. Not a plug-in. No charge port.",
    "Sport, Sport-L, and Touring hybrid EPA is 46/41/44. EX-L Hybrid is 51/44/48.",
    "Every trim is front-wheel drive.",
    "Moonroof, heated front seats, dual-zone climate, Blind Spot Information, and Rear Cross Traffic Monitor start at SE.",
    "Leather starts at EX-L Hybrid. Sport Hybrid has heated cloth, not leather.",
    "Honda Sensing is standard. The driver still drives. It is not self-driving.",
    "Touring Hybrid has Google built-in, a 6-inch HUD, Bose 12-speaker audio, ventilated front seats, and Low Speed Braking Control.",
    "Every trim has a 10.2-inch digital instrument cluster.",
    "Alexa Built-in is standard on Sport Hybrid and above.",
    "Cargo volume is 16.7 cu ft. Rear legroom is 40.8 in. Front legroom is 42.3 in.",
    "LX uses cloth and a one-piece fold-down rear seat. SE and above get a 60/40 split.",
    "LED headlights, taillights, DRLs, and turn indicators are standard. Auto high-beam is part of Honda Sensing.",
    "Honda lists the 2026 Accord among Car and Driver 10Best, a 40th appearance. Awards are not a substitute for the sticker.",
    "Honda says hybrid Accords were more than 50% of Accord sales in 2025. Use that as context, then quote this unit.",
    "Never invent APR, incentives, competitor numbers, or unpublished specs. Confirm VIN and window sticker.",
]

ACCORD_MODULE_FACTS: Dict[int, List[str]] = {
    1: [
        "The 2026 Accord keeps the familiar shape. Published changes are equipment, not a new body.",
        "LX and SE get a 9-inch screen, wireless CarPlay, and a wireless charger. SE also moves to 19-inch wheels.",
        "Starting MSRP is $28,395 for LX. Destination is $1,195 extra.",
    ],
    2: [
        "2026 SE uses 19-inch Berlina Black wheels with a machined face. EX-L stays on 17-inch Pewter Gray.",
        "Sport Hybrid adds black window trim. Sport and Sport-L add black decklid badging.",
        "One-touch power moonroof starts at SE. LX does not have it.",
        "Photos show the story. The VIN and window sticker confirm color, wheels, and packages on this unit.",
        "Cargo volume is 16.7 cu ft.",
        "Smart Entry with Walk Away Auto Lock is standard.",
        "Some colors are premium, typically +$455. Confirm this paint on the sticker.",
    ],
    3: [
        "LX and SE: 1.5-liter turbo, 192 hp and 192 lb-ft, CVT. LX EPA 29/37/32. SE EPA 28/36/31.",
        "Sport Hybrid and above: 2.0-liter hybrid, 204 hp combined. Sport, Sport-L, and Touring EPA 46/41/44. EX-L Hybrid 51/44/48.",
        "The Accord Hybrid has no charge port. Do not tell a shopper they can plug it in.",
        "Hybrids add Sport and Individual to Econ and Normal. Deceleration selectors change regenerative braking.",
        "Published tank size is 14.8 gallons on the turbo and 12.8 on the hybrid.",
        "Quote EPA from the Monroney for this VIN. Do not reuse last year’s SE rating.",
    ],
    4: [
        "LX uses cloth and a one-piece fold-down rear seat. SE and above get a 60/40 split.",
        "Heated front seats and dual-zone climate start at SE. Sport Hybrid has heated cloth, not leather.",
        "Leather starts at EX-L Hybrid. Confirm seat material on this sticker.",
        "Front/rear legroom 42.3 / 40.8 in. Cargo 16.7 cu ft. Five seats.",
        "Touring adds ventilated front seats, heated rear seats, and a heated steering wheel.",
        "LX audio is 160-watt, 4 speakers. SE through Sport-L use 180-watt, 8 speakers. Touring uses Bose 12-speaker.",
    ],
    5: [
        "2026 LX and SE use a 9-inch color touchscreen. Hybrids stay on the 12.3-inch screen.",
        "Wireless Apple CarPlay and wireless Android Auto are standard on every 2026 Accord.",
        "The Qi charger is standard on LX and SE as well as the hybrids.",
        "Every trim has a 10.2-inch digital instrument cluster.",
        "Google built-in and a 6-inch HUD are Touring Hybrid only.",
        "Alexa Built-in starts at Sport Hybrid. HondaLink is standard. Some remote features need enrollment.",
    ],
    6: [
        "Honda Sensing is standard: CMBS, RDM, LDW, FCW, ACC with Low-Speed Follow, LKAS with Traffic Jam Assist, TSR, and Auto High-Beam.",
        "Sensing can alert and assist. It does not make the Accord self-driving.",
        "Blind Spot Information and Rear Cross Traffic Monitor start at SE. LX does not have them.",
        "Low Speed Braking Control, parking sensors, multi-angle camera, and rain-sensing wipers are Touring Hybrid. EX-L also gets parking sensors.",
        "Name the assists that are on this trim. Do not borrow Touring equipment for an LX walkaround.",
    ],
    7: [
        "Start with the buyer’s must-haves, then show the published step-up. Confirm MSRP on this sticker.",
        "SE adds the 19-inch wheels, moonroof, heated seats, dual-zone climate, and Blind Spot.",
        "Sport Hybrid is the first hybrid: 12.3-inch screen, heated cloth, black exterior trim. Leather is not included.",
        "Destination is $1,195 extra. Taxes, title, license, and dealer fees stay extra unless policy says otherwise.",
        "If a price or package is unpublished, say Verify with OEM / the sticker. Do not invent a number.",
    ],
    8: [
        "Compare published Accord facts. Do not invent competitor horsepower, MPG, or price.",
        "Match turbo vs hybrid to commute, family space, and must-have equipment.",
        "Honda says hybrid Accords were more than 50% of Accord sales in 2025. Use that as context, then quote this unit.",
        "Honda lists the 2026 Accord among Car and Driver 10Best, a 40th appearance. Awards are not a substitute for the sticker.",
        "If you do not know, say you will confirm. A guessed competitor number is a compliance miss.",
    ],
    9: [
        "Price, payment, hybrid value, and “I need to think” usually hide an unanswered trim, trade, or monthly number.",
        "Answer equipment pushback by reading this unit, not a brochure photo.",
        "Payment talk stays with the desk. Do not quote a rate or incentive that is not live policy.",
        "Name the concern, then point to a verified fact or a next step.",
        "A test drive, a desk visit, or a second look at the sticker beats a vague “let me know.”",
    ],
    10: [
        "Walk the car, then confirm every claim on this VIN before numbers.",
        "EMI math is illustrative. Tax, term, and eligibility stay with the desk.",
        "Starting MSRP $28,395 excludes $1,195 destination.",
        "Ask for the drive, the trade appraisal, or the manager intro. Do not invent a discount.",
        "Repeat trim, verified equipment, and what still needs confirmation.",
    ],
}

_HEADER_PREFIXES = ("Vehicle:", "Status:", "Module ", "Step:", "Disclosure:")
_STOPWORDS = {
    "what",
    "which",
    "when",
    "where",
    "does",
    "this",
    "that",
    "with",
    "from",
    "have",
    "the",
    "and",
    "for",
    "are",
    "you",
    "how",
    "can",
    "should",
    "about",
    "every",
    "into",
    "your",
    "before",
    "after",
    "will",
    "need",
}
_TUTOR_WORDS = {
    "confirm",
    "sticker",
    "window",
    "lesson",
    "verified",
    "cannot",
    "quote",
    "published",
    "customer",
    "shopper",
    "answer",
    "facts",
    "point",
    "only",
    "stay",
    "check",
    "unit",
    "car",
    "lot",
    "say",
    "tell",
    "still",
    "drive",
    "driver",
}


def _is_accord_2026(blueprint: Dict[str, Any]) -> bool:
    blob = " ".join(
        str(blueprint.get(key) or "") for key in ("vehicleQuery", "make", "model", "modelYear")
    ).lower()
    return (
        "honda" in blob
        and "accord" in blob
        and ("2026" in blob or blueprint.get("modelYear") == 2026)
    )


def _module_title(blueprint: Dict[str, Any], module_index: int) -> str:
    modules = blueprint.get("modules") or []
    if 1 <= module_index <= len(modules):
        title = str((modules[module_index - 1] or {}).get("title") or "").strip()
        if title:
            return title
    return MODULE_TITLES[max(0, min(len(MODULE_TITLES) - 1, module_index - 1))]


def build_course_facts(blueprint: Dict[str, Any], module_index: int, step_index: int) -> str:
    title = _module_title(blueprint, module_index)
    step = STEP_LABELS[max(0, min(4, step_index))]
    bits = [
        f"Vehicle: {blueprint.get('vehicleQuery')}",
        f"Status: {blueprint.get('status')}",
        f"Module {module_index}: {title}",
        f"Step: {step}",
        f"Disclosure: {blueprint.get('disclosure') or 'Confirm VIN and window sticker.'}",
    ]
    compare = blueprint.get("yearCompare") or {}
    for change in compare.get("lineupChanges") or []:
        bits.append(
            f"Year change: {change.get('title')}. {change.get('detail')} Applies to: {change.get('appliesTo') or 'see detail'}."
        )
    for trim in blueprint.get("trims") or []:
        bits.append(
            "Trim {name}: MSRP {msrp}; {powertrain}; MPG {mpg}; screen {screen}; wheels {wheels}; seating {seating}; notes {notes}".format(
                name=trim.get("name"),
                msrp=trim.get("msrp"),
                powertrain=trim.get("powertrain"),
                mpg=trim.get("mpg"),
                screen=trim.get("screen"),
                wheels=trim.get("wheels"),
                seating=trim.get("seating"),
                notes=trim.get("notes"),
            )
        )
        for feature in trim.get("features") or []:
            bits.append(f"{trim.get('name')} feature: {feature}")
        for missing in trim.get("notIncluded") or []:
            bits.append(f"{trim.get('name')} does not include: {missing}")
    for module in blueprint.get("modules") or []:
        for lesson in module.get("lessons") or []:
            learn = lesson.get("learn") or {}
            bits.append(f"Lesson {lesson.get('title')}: {learn.get('headline')}")
            for point in learn.get("keyPoints") or []:
                bits.append(f"Key point: {point}")
            for faq in lesson.get("faqs") or []:
                bits.append(f"FAQ {faq.get('question')} -> {faq.get('answer')}")
    if _is_accord_2026(blueprint):
        bits.extend(ACCORD_FACTS)
        bits.extend(ACCORD_MODULE_FACTS.get(module_index) or [])
    return "\n".join(str(bit) for bit in bits if bit)


def starter_questions(blueprint: Dict[str, Any], module_index: int, step_index: int) -> List[str]:
    title = _module_title(blueprint, module_index)
    vehicle = str(blueprint.get("vehicleQuery") or "this vehicle")
    step = STEP_LABELS[max(0, min(4, step_index))]
    questions = [
        f"What must I confirm on this VIN before I talk about {title}?",
        f"What is the one fact from {step} I should not get wrong?",
        f"How should I explain {title} in one customer sentence?",
    ]
    if step_index == 3:
        questions = [
            f"Which {title} fact should I review before the knowledge check?",
            "What VIN detail should I confirm before I quote a spec?",
            f"How do I explain {title} without inventing a number?",
        ]
    if _is_accord_2026(blueprint) and module_index == 1:
        questions = [
            "What changed on the 2026 Accord versus 2025?",
            "Which screen does a 2026 LX use?",
            "Is wireless CarPlay standard on every 2026 Accord?",
        ]
    elif _is_accord_2026(blueprint) and module_index == 3:
        questions = [
            "Is the Accord Hybrid a plug-in?",
            "What is the published LX EPA?",
            "Which trims use the 192 hp turbo?",
        ]
    elif _is_accord_2026(blueprint) and module_index == 5:
        questions = [
            "Does the LX get the 12.3-inch screen?",
            "When does the wireless charger become standard?",
            "Which trim has the HUD?",
        ]
    elif _is_accord_2026(blueprint) and module_index == 6:
        questions = [
            "Is Honda Sensing self-driving?",
            "When does Blind Spot Information start?",
            "What safety equipment is Touring-only?",
        ]
    elif _is_accord_2026(blueprint) and module_index == 9:
        questions = [
            "How do I handle a payment objection without quoting APR?",
            "What do I do when a shopper says they need to think?",
            "Why do I answer equipment questions from this VIN?",
        ]
    return [q.replace("this vehicle", vehicle) for q in questions]


def _tokens(text: str) -> List[str]:
    cleaned = (text or "").replace(",", "")
    return re.findall(r"\d+(?:\.\d+)?", cleaned)


def _content_words(text: str) -> List[str]:
    return [
        word
        for word in re.findall(r"[a-z0-9]+", (text or "").lower())
        if len(word) > 2 and word not in _STOPWORDS
    ]


def retrieve_fact_lines(question: str, facts: str) -> List[str]:
    words = _content_words(question)
    scored = []
    for line in facts.splitlines():
        text = line.strip()
        if not text or text.startswith(_HEADER_PREFIXES):
            continue
        hits = sum(1 for word in words if word in text.lower())
        if hits:
            scored.append((hits, text))
    scored.sort(key=lambda item: item[0], reverse=True)
    picked: List[str] = []
    for _, line in scored:
        if line not in picked:
            picked.append(line)
        if len(picked) == 3:
            break
    return picked


def _answer_supported(answer: str, facts: str) -> bool:
    allowed = set(_content_words(facts))
    allowed.update(_TUTOR_WORDS)
    allowed.update(_STOPWORDS)
    return all(word in allowed for word in _content_words(answer))


def _answer_numbers_grounded(answer: str, facts: str) -> bool:
    allowed = set(_tokens(facts))
    allowed.update({"1", "2", "3", "4", "5", "10", "80"})
    return all(token in allowed for token in _tokens(answer))


def _claims_safe(answer: str) -> bool:
    lower = (answer or "").lower()
    if re.search(r"self[- ]driving", lower) and not re.search(
        r"\bnot\b.{0,32}self[- ]driving|self[- ]driving.{0,32}\bnot\b|does not make",
        lower,
    ):
        return False
    if re.search(r"plug[- ]in", lower) and not re.search(
        r"not a plug[- ]in|not plug[- ]in|no charge port|cannot plug",
        lower,
    ):
        return False
    if re.search(r"\bapr\b.{0,16}\d|\d+(?:\.\d+)?\s*%\s*apr", lower):
        return False
    return True


def _follow_ups(
    question: str, blueprint: Dict[str, Any], module_index: int, step_index: int
) -> List[str]:
    q = (question or "").strip().lower()
    asked = q
    follow = [
        item
        for item in starter_questions(blueprint, module_index, step_index)
        if item.lower() != asked
    ]
    extra = "What should I confirm on this VIN before I quote that?"
    if extra.lower() not in {item.lower() for item in follow}:
        follow.append(extra)
    return follow[:3]


def grounded_tutor_answer(
    question: str,
    facts: str,
    blueprint: Dict[str, Any],
    module_index: int,
    step_index: int,
) -> Dict[str, Any]:
    picked = retrieve_fact_lines(question, facts)
    if picked:
        answer = " ".join(picked)
        if "vin" not in answer.lower():
            answer = f"{answer} Confirm this VIN and window sticker before you quote it."
    else:
        answer = (
            "I can only answer from this lesson’s verified facts. "
            "That point is not in the lesson facts, so confirm it on this VIN and window sticker."
        )
    return {
        "source": "grounded",
        "answer": answer[:900],
        "followUps": _follow_ups(question, blueprint, module_index, step_index),
        "grounded": True,
    }


def answer_tutor(
    *,
    blueprint: Dict[str, Any],
    module_index: int,
    step_index: int,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    lesson_facts: Optional[List[str]] = None,
) -> Dict[str, Any]:
    facts = build_course_facts(blueprint, module_index, step_index)
    fallback = grounded_tutor_answer(question, facts, blueprint, module_index, step_index)
    if not (question or "").strip():
        return {
            "source": "grounded",
            "answer": "",
            "followUps": starter_questions(blueprint, module_index, step_index),
            "grounded": True,
        }
    retrieved = retrieve_fact_lines(question, facts)
    if not retrieved:
        return fallback
    if not (getattr(settings, "OPENAI_API_KEY", None) or "").strip():
        return fallback
    history_blob = "\n".join(
        f"{row.get('role')}: {row.get('content')}"
        for row in (history or [])[-8:]
        if row.get("content")
    )
    knowledge_rule = (
        "The current step is Knowledge Check. Teach the concept. Do not reveal quiz answers, match keys, or blank answers."
        if step_index == 3
        else "Answer the lesson question directly."
    )
    retrieved_blob = "\n".join(retrieved)
    try:
        parsed = openai_chat_json_sync(
            system=(
                "You are a car-sales lesson tutor. Return JSON with keys answer and followUps. "
                "followUps is an array of 3 short questions the rep is likely to ask next. "
                "Use only COURSE FACTS. Do not add equipment, prices, MPG, awards, or competitor claims. "
                "If the answer is not in COURSE FACTS, say you cannot confirm it "
                "and tell the rep to check this VIN and window sticker. "
                "Never invent APR, incentives, competitor numbers, equipment, MPG, prices, or awards. "
                "Never call Honda Sensing self-driving. Never call the Accord Hybrid a plug-in. "
                f"{knowledge_rule} "
                "Keep the answer to 2-4 sentences in plain sales language."
            ),
            user=(
                f"COURSE FACTS:\n{retrieved_blob}\n\n"
                f"Conversation:\n{history_blob or '(start)'}\n\nQuestion: {question}"
            ),
            temperature=0,
            timeout=35.0,
        )
        answer = str((parsed or {}).get("answer") or "").strip()
        follow = (parsed or {}).get("followUps") or []
        clean_follow = [
            str(item).strip()[:180]
            for item in follow
            if str(item).strip() and _answer_numbers_grounded(str(item), facts)
        ][:3]
        if (
            not answer
            or not _answer_numbers_grounded(answer, facts)
            or not _claims_safe(answer)
            or not _answer_supported(answer, facts)
        ):
            return fallback
        if len(clean_follow) < 3:
            clean_follow = fallback["followUps"]
        return {
            "source": "openai",
            "answer": answer[:900],
            "followUps": clean_follow,
            "grounded": True,
        }
    except Exception:
        logger.exception("course tutor OpenAI fallback")
        return fallback
