"""Customer-language teaching, watch links, and FAQ primers. Never invents specs."""

from __future__ import annotations

from typing import Any, Dict, List

ACCORD_2026_PHOTOS: Dict[str, Any] = {
    "exteriorUrl": "/vehicles/2026-honda-accord/exterior.jpg",
    "interiorUrl": "/vehicles/2026-honda-accord/interior.jpg",
    "detailUrl": "/vehicles/2026-honda-accord/detail.jpg",
    "engineUrl": "/vehicles/2026-honda-accord/engine.jpg",
    "sourceUrl": "https://automobiles.honda.com/2026/accord-sedan/gallery",
    "verifiedAt": "2026-12-23T00:00:00+00:00",
    "caption": (
        "Official 2026 Honda Accord gallery. Cabin, screen, and engine photos show the hybrid. "
        "LX/SE use the 9-inch screen and 1.5 turbo. Confirm this VIN and window sticker before quoting equipment."
    ),
}

ACCORD_2026_WATCH: List[Dict[str, Any]] = [
    {
        "title": "Meet the 2026 Honda Accord",
        "url": "https://www.youtube.com/watch?v=bW5rXax7DPo",
        "videoId": "bW5rXax7DPo",
        "source": "Honda",
        "why": "Official overview of design, hybrid, cabin tech, and safety.",
        "topics": ["plain", "exterior", "interior", "engine"],
    },
    {
        "title": "2026 Accord refreshed walkthrough",
        "url": "https://www.youtube.com/watch?v=FfwYP3Y2nzc",
        "videoId": "FfwYP3Y2nzc",
        "source": "Car Confections",
        "why": "Exterior, cabin, screens, rear seat, and drive. Use it to hear how reviewers explain the car.",
        "topics": ["exterior", "interior", "engine", "mileage", "plain"],
    },
    {
        "title": "2026 Accord upgrades explained",
        "url": "https://www.youtube.com/watch?v=elOaoRx2nM4",
        "videoId": "elOaoRx2nM4",
        "source": "Gold Pony",
        "why": "LX-focused look at the 9-inch screen, wireless charger, and what did not change.",
        "topics": ["interior", "plain"],
    },
    {
        "title": "Sport-L Hybrid vs EX-L Hybrid",
        "url": "https://www.youtube.com/watch?v=sTgrPb4lUD4",
        "videoId": "sTgrPb4lUD4",
        "source": "The Car Compass",
        "why": "Helps you keep Sport-L leather separate from EX-L’s higher MPG.",
        "topics": ["engine", "mileage", "interior"],
    },
    {
        "title": "Touring Hybrid likes and dislikes",
        "url": "https://www.youtube.com/watch?v=Rv7SI6_VXr4",
        "videoId": "Rv7SI6_VXr4",
        "source": "Untamed Reviews",
        "why": "Touring cabin walk. Quote Honda specs, not reviewer opinions, when a customer asks.",
        "topics": ["interior", "plain"],
    },
    {
        "title": "Dealer Touring Hybrid walk-around",
        "url": "https://www.youtube.com/watch?v=2mSIIOIObBk",
        "videoId": "2mSIIOIObBk",
        "source": "Serra Honda O'Fallon",
        "why": "Lot-style walkaround of trunk, seats, and Touring cabin features.",
        "topics": ["exterior", "interior"],
    },
]

_EXPLAINERS: Dict[str, List[Dict[str, str]]] = {
    "exterior": [
        {
            "topic": "exterior",
            "title": "What changed on the outside",
            "techTerm": "Sport black accents",
            "plainTalk": "The 2026 body is still the same Accord shape. Sport Hybrid adds black window trim. Sport and Sport-L add black trunk badging. SE gets 19-inch wheels this year.",
            "customerLine": "Walk the car first. The 2026 Sport looks darker around the windows, and this year’s SE sits on 19-inch wheels. I’ll confirm the exact trim on your sticker.",
        },
        {
            "topic": "exterior",
            "title": "Photo is a map, not the unit",
            "techTerm": "Monroney / window sticker",
            "plainTalk": "Marketing photos show a sample car. Color, wheels, and packages belong to this VIN.",
            "customerLine": "This photo helps us point. The sticker on this car is what we can actually promise.",
        },
    ],
    "interior": [
        {
            "topic": "interior",
            "title": "The cabin in customer language",
            "techTerm": "9-in. vs 12.3-in. touchscreen",
            "plainTalk": "LX and SE now get a 9-inch screen, wireless CarPlay and Android Auto, and a wireless phone charger. Hybrid trims keep the larger 12.3-inch screen. Leather starts at EX-L. HUD, Bose, and ventilated seats are Touring.",
            "customerLine": "Sit in it. Base and SE now have the bigger 9-inch screen and wireless phone pairing. Leather, the head-up display, and cooled seats depend on the trim — I’ll read that off this car’s sticker.",
        },
        {
            "topic": "interior",
            "title": "Heated seats are not on every Accord",
            "techTerm": "Heated vs ventilated seats",
            "plainTalk": "LX does not have heated seats. SE, Sport Hybrid, and up do. Ventilated seats are Touring only.",
            "customerLine": "If heated seats matter, we start at SE. Cooled seats are the Touring step-up. I’ll show you on this unit.",
        },
    ],
    "engine": [
        {
            "topic": "engine",
            "title": "Turbo vs hybrid, no jargon",
            "techTerm": "1.5L turbo vs two-motor hybrid",
            "plainTalk": "LX and SE use a 1.5-liter turbo gas engine, 192 hp. Hybrid trims use a 2.0-liter gas engine plus electric motors, 204 hp and 247 lb-ft. The Accord Hybrid is not a plug-in. You fill it with gas; the electric motors help in town and recover energy when you slow down.",
            "customerLine": "Two choices: the turbo gas Accord, or the hybrid. The hybrid does not need a charger. You still use gas, and the electric motors help most in stop-and-go driving.",
        },
        {
            "topic": "engine",
            "title": "Why the hybrid feels different",
            "techTerm": "Two-motor hybrid, no conventional CVT",
            "plainTalk": "Honda’s hybrid uses two electric motors to drive and to make electricity. It does not use a traditional automatic or CVT the way the turbo cars do.",
            "customerLine": "On the hybrid, the electric motors do a lot of the work in town, so it feels smooth and quiet off the light. We’ll feel that on the drive.",
        },
    ],
    "mileage": [
        {
            "topic": "mileage",
            "title": "How to read the three MPG numbers",
            "techTerm": "EPA city / highway / combined",
            "plainTalk": "The three numbers are city, highway, and combined. EX-L Hybrid is the mileage leader at 51/44/48. Sport, Sport-L, and Touring hybrids are 46/41/44. LX turbo is 29/37/32. 2026 SE is 28/36/31.",
            "customerLine": "Those three numbers are city, highway, and combined. If you want the best Accord MPG, that’s EX-L Hybrid at 51 city. Your real mileage still depends on how and where you drive.",
        },
        {
            "topic": "mileage",
            "title": "Do not promise a payback date",
            "techTerm": "Payback honesty",
            "plainTalk": "Hybrid savings depend on the buyer’s miles and local gas price. Never invent a two-year payback.",
            "customerLine": "Tell me your weekly miles and I’ll help you compare fuel cost. I won’t guess a payback date.",
        },
    ],
    "plain": [
        {
            "topic": "plain",
            "title": "Honda Sensing in plain English",
            "techTerm": "Honda Sensing / ACC / LKAS",
            "plainTalk": "Honda Sensing is a set of driver assists: it can warn or brake for a collision, help keep a following gap, and help keep the car in the lane. The driver still steers and watches the road. It is not self-driving.",
            "customerLine": "Sensing is a helper, not a self-driving car. It can watch following distance and help keep you in the lane, and you stay in charge.",
        },
        {
            "topic": "plain",
            "title": "Wireless CarPlay without the cable talk",
            "techTerm": "Wireless Apple CarPlay / Android Auto",
            "plainTalk": "You can put maps and music from the phone on the car screen without plugging in. 2026 made this standard on every Accord, including LX and SE.",
            "customerLine": "Your phone can connect without a cord now, even on the LX. I’ll pair it with you in the car.",
        },
    ],
}

_FAQS: Dict[str, List[Dict[str, str]]] = {
    "les-m1-exterior": [
        {
            "kind": "faq",
            "question": "Is this the 2026 or last year’s Accord?",
            "answer": "Check the window sticker year. 2026 Sport Hybrid has black window trim; SE has 19-inch wheels. Do not guess from a photo.",
        },
        {
            "kind": "objection",
            "question": "It looks the same as my 2023. Why pay more?",
            "answer": "Agree the shape is familiar, then point to verified 2026 changes: bigger standard screen on LX/SE, wireless CarPlay, wireless charger, SE 19-inch wheels. Confirm this unit.",
        },
        {
            "kind": "faq",
            "question": "Is this the hybrid or the turbo?",
            "answer": "Read the badge and sticker. Hybrid trims start at Sport Hybrid. LX and SE are the 1.5 turbo.",
        },
    ],
    "les-m1-cabin": [
        {
            "kind": "faq",
            "question": "Does this one have a head-up display?",
            "answer": "HUD is Touring only on the 2026 sheet. If this VIN is not Touring, say so and show what this trim does have.",
        },
        {
            "kind": "objection",
            "question": "The Sport Hybrid should have leather. The ad said luxury.",
            "answer": "Sport Hybrid has heated cloth seats. Leather starts at EX-L. Read the sticker together.",
        },
        {
            "kind": "faq",
            "question": "Can I use my phone without a cable?",
            "answer": "2026 Accord has wireless CarPlay and Android Auto standard, plus a wireless charger. Confirm the phone is compatible.",
        },
    ],
    "les-m2-lineup": [
        {
            "kind": "faq",
            "question": "What’s the difference between SE and Sport Hybrid?",
            "answer": "SE is the turbo with heated seats, moonroof, Blind Spot, and 19-inch wheels, 28/36/31. Sport Hybrid is the first hybrid: 204 hp, 46/41/44, 12.3-inch screen, heated cloth. Leather starts at EX-L.",
        },
        {
            "kind": "objection",
            "question": "Just tell me the cheapest hybrid payment.",
            "answer": "Sport Hybrid is the first hybrid. Quote MSRP with the fee disclaimer. Do not invent a payment or APR.",
        },
    ],
    "les-m2-traps": [
        {
            "kind": "faq",
            "question": "Which Accord gets the best MPG?",
            "answer": "EX-L Hybrid, 51/44/48 on the 2026 EPA sheet. Sport-L is leather like EX-L but 46/41/44.",
        },
        {
            "kind": "objection",
            "question": "Sport-L and EX-L are both leather, so they’re the same.",
            "answer": "Both can have leather. EX-L is the 51 city / 48 combined car with parking sensors. Sport-L keeps the Sport look and 46/41/44.",
        },
    ],
    "les-m3-discovery": [
        {
            "kind": "faq",
            "question": "I drive 40 miles a day. Is the hybrid worth it?",
            "answer": "Ask city vs highway miles, passengers, and must-have equipment. Compare verified MPG. Do not promise a payback period.",
        },
        {
            "kind": "objection",
            "question": "Hybrids are slow.",
            "answer": "The 2026 Accord Hybrid is rated 204 hp and 247 lb-ft. Offer a drive rather than arguing. Do not invent 0-60 times.",
        },
    ],
    "les-m3-compete": [
        {
            "kind": "objection",
            "question": "The other store quoted a lower payment.",
            "answer": "Ask what term, down payment, and fees they used. Do not invent an APR or match an unverified rebate.",
        },
        {
            "kind": "faq",
            "question": "How does this compare with Camry?",
            "answer": "Only compare numbers you can cite. If you do not have a current Camry sheet, say you will confirm.",
        },
    ],
    "les-m4-price": [
        {
            "kind": "faq",
            "question": "Is that the out-the-door price?",
            "answer": "No. MSRP excludes destination, taxes, title, license, and dealer fees. Read the disclaimer with the number.",
        },
        {
            "kind": "objection",
            "question": "Just give me a number I can take home.",
            "answer": "Give MSRP, the fee disclaimer, and offer a desk pencil. Do not invent drive-off.",
        },
    ],
    "les-m4-apr": [
        {
            "kind": "faq",
            "question": "What rate can you do?",
            "answer": "APR depends on current programs and this VIN. If the desk has not confirmed it, do not quote a rate.",
        },
        {
            "kind": "objection",
            "question": "Honda.com showed 1.9%. Match it.",
            "answer": "Programs change and are VIN-specific. Verify live before quoting. Never invent 1.9%.",
        },
    ],
    "les-m5-objections": [
        {
            "kind": "objection",
            "question": "Your price is higher than the ad I saw.",
            "answer": "Ask to see the ad. Check whether it was MSRP, a lease, or a different trim. Stay inside fee and APR rules.",
        },
        {
            "kind": "objection",
            "question": "I can get a better deal if I leave.",
            "answer": "Acknowledge it, return to this VIN’s verified equipment and the disclosed numbers. Do not invent a discount.",
        },
    ],
    "les-m5-next": [
        {
            "kind": "faq",
            "question": "If the numbers work, I can take it today.",
            "answer": "Offer a drive or a VIN-specific pencil with disclosed fees. Do not promise an unconfirmed rebate to force a signature.",
        },
        {
            "kind": "objection",
            "question": "I need to think about it.",
            "answer": "Ask what is still unanswered — trim, payment, or trade — and set a specific next step.",
        },
    ],
}

_LESSON_TOPICS = {
    "les-m1-exterior": ["exterior", "plain"],
    "les-m1-cabin": ["interior", "plain"],
    "les-m2-lineup": ["engine", "mileage", "plain"],
    "les-m2-traps": ["interior", "mileage", "engine"],
    "les-m3-discovery": ["mileage", "engine"],
    "les-m3-compete": ["plain", "mileage"],
    "les-m4-price": ["plain"],
    "les-m4-apr": ["plain"],
    "les-m5-objections": ["plain"],
    "les-m5-next": ["plain"],
}


def _generic_explainers(grounding: Dict[str, Any]) -> List[Dict[str, str]]:
    label = (
        " ".join(
            str(part)
            for part in (grounding.get("modelYear"), grounding.get("make"), grounding.get("model"))
            if part
        )
        or "this vehicle"
    )
    return [
        {
            "topic": "plain",
            "title": f"Explain {label} in customer language",
            "techTerm": "Verified spec",
            "plainTalk": "Translate only confirmed facts. If a number is not on the OEM sheet or this VIN, say you will confirm it.",
            "customerLine": "I’ll stick to what’s on this car’s sticker and confirm anything that isn’t published yet.",
        }
    ]


def _pick_explainers(
    topics: List[str], verified_accord: bool, grounding: Dict[str, Any]
) -> List[Dict[str, str]]:
    if not verified_accord:
        return _generic_explainers(grounding)
    # Keep every customer-language topic available on each lesson so a rep can jump
    # from exterior to cabin, hybrid, MPG, and plain-English terms without leaving Learn.
    rows: List[Dict[str, str]] = []
    for topic in ("exterior", "interior", "engine", "mileage", "plain"):
        rows.extend(_EXPLAINERS.get(topic) or [])
    return rows


def _pick_watch(_topics: List[str], verified_accord: bool) -> List[Dict[str, Any]]:
    if not verified_accord:
        return []
    return list(ACCORD_2026_WATCH)


def _generic_faqs(lesson: Dict[str, Any]) -> List[Dict[str, str]]:
    opening = (
        (lesson.get("practice") or {}).get("openingLine") or "Tell me about this car."
    ).strip()
    return [
        {
            "kind": "faq",
            "question": opening,
            "answer": "Answer with verified facts only. If the spec is unpublished, say Verify OEM/VIN before quoting.",
        },
        {
            "kind": "objection",
            "question": "Can you just give me a better price or rate?",
            "answer": "Do not invent a discount, APR, or incentive. Verify live programs and disclose fees.",
        },
    ]


def enrich_blueprint(payload: Dict[str, Any], grounding: Dict[str, Any]) -> Dict[str, Any]:
    verified_accord = bool(grounding.get("specsVerified")) and grounding.get("modelYear") == 2026
    photos = grounding.get("photos") or {}
    if verified_accord:
        payload["watchLinks"] = ACCORD_2026_WATCH
    for module in payload.get("modules") or []:
        for lesson in module.get("lessons") or []:
            lid = str(lesson.get("id") or "")
            topics = _LESSON_TOPICS.get(lid) or ["plain"]
            lesson["explainers"] = _pick_explainers(topics, verified_accord, grounding)
            lesson["watchLinks"] = _pick_watch(topics, verified_accord)
            lesson["faqs"] = _FAQS.get(lid) or _generic_faqs(lesson)
            visual = lesson.get("visualExplorer")
            if isinstance(visual, dict) and photos:
                visual["exteriorUrl"] = photos.get("exteriorUrl")
                visual["interiorUrl"] = photos.get("interiorUrl")
                visual["detailUrl"] = photos.get("detailUrl")
                visual["engineUrl"] = photos.get("engineUrl")
                visual["sourceUrl"] = photos.get("sourceUrl") or visual.get("sourceUrl")
                visual["verifiedAt"] = photos.get("verifiedAt") or visual.get("verifiedAt")
                visual["caption"] = photos.get("caption")
                visual["hotspots"] = _hotspots(visual.get("hotspots") or [])
                lesson["visualExplorer"] = visual
    return payload


def _hotspots(existing: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    by_id = {str(item.get("id")): item for item in existing}
    defaults = [
        {
            "id": "hs-front",
            "angle": "exterior",
            "xPct": 50,
            "yPct": 48,
            "label": "Front fascia",
            "benefit": "Point to lights and Honda badge, then confirm trim on this unit.",
            "policyRef": "policy.vin.sticker",
        },
        {
            "id": "hs-cabin",
            "angle": "interior",
            "xPct": 58,
            "yPct": 38,
            "label": "Screens and cluster",
            "benefit": "This cabin photo is a hybrid trim. LX/SE use the 9-inch screen. Confirm this sticker.",
            "policyRef": "policy.vin.sticker",
        },
        {
            "id": "hs-screen",
            "angle": "detail",
            "xPct": 62,
            "yPct": 42,
            "label": "Hybrid Power Flow",
            "benefit": "On hybrids, the screen can show gas and electric working together. Not a plug-in.",
            "policyRef": "policy.vin.sticker",
        },
        {
            "id": "hs-engine",
            "angle": "engine",
            "xPct": 48,
            "yPct": 46,
            "label": "Two-motor hybrid",
            "benefit": "Gas engine plus electric motors. No charge port on this Accord Hybrid.",
            "policyRef": "policy.vin.sticker",
        },
    ]
    out = []
    for item in defaults:
        merged = {**item, **(by_id.get(item["id"]) or {})}
        merged["angle"] = item["angle"]
        out.append(merged)
    return out
