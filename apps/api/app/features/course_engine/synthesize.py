"""Deterministic multi-module, multi-lesson blueprint synthesis from grounded facts."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import uuid4

from app.features.course_engine.schemas import CourseBlueprint


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _due(days: int = 0) -> str:
    return (_now() + timedelta(days=days)).isoformat()


def _srs() -> Dict[str, Any]:
    return {"reps": 0, "intervalDays": 0, "easeFactor": 2.5, "dueAt": _due(0)}


def _policy_ids(context: Dict[str, Any]) -> List[str]:
    return [c["policyId"] for c in context.get("chunks") or [] if c.get("policyId")]


def _chunk_text(context: Dict[str, Any], policy_id: str) -> str:
    for chunk in context.get("chunks") or []:
        if chunk.get("policyId") == policy_id:
            return str(chunk.get("text") or "")
    return ""


def _trim_lines(grounding: Dict[str, Any]) -> List[str]:
    lines = []
    for trim in grounding.get("trims") or []:
        msrp = trim.get("msrp")
        price = f"${msrp:,} MSRP" if isinstance(msrp, int) else "MSRP unconfirmed — verify OEM/VIN"
        lines.append(
            f"{trim.get('name')}: {price}; {trim.get('powertrain') or 'powertrain unconfirmed'}; "
            f"{trim.get('mpg') or 'MPG unconfirmed'} MPG. {trim.get('notes') or ''}".strip()
        )
    return lines


def _vehicle_label(grounding: Dict[str, Any], query: str) -> str:
    parts = [
        str(grounding.get("modelYear") or ""),
        grounding.get("make") or "",
        grounding.get("model") or "",
    ]
    label = " ".join(p for p in parts if p).strip()
    return label or query.strip()


def _flash(
    fid: str, front: str, back: str, category: str, policy: Optional[str] = None
) -> Dict[str, Any]:
    return {
        "id": fid,
        "front": front,
        "back": back,
        "category": category,
        "policyRef": policy,
        "srs": _srs(),
    }


def _practice(
    channel: str, persona: str, opening: str, context: Dict[str, Any], extra_fails: List[str]
) -> Dict[str, Any]:
    refs = _policy_ids(context)[:5]
    guardrails = [
        _chunk_text(context, "policy.apr.guardrail") or "Never invent APRs or incentives.",
        _chunk_text(context, "policy.vin.sticker")
        or "Verify VIN and window sticker before quoting.",
        _chunk_text(context, "policy.pricing.disclaimer")
        or "MSRP excludes destination and dealer fees.",
    ]
    fails = [
        "Inventing an APR, rebate, or incentive",
        "Quoting price without the destination/fee disclaimer",
        *extra_fails,
    ]
    return {
        "channel": channel,
        "persona": persona,
        "openingLine": opening,
        "guardrails": [g for g in guardrails if g],
        "criticalFailRules": fails,
        "rubricWeights": {
            "factAccuracy": 30,
            "benefitMapping": 25,
            "suitability": 20,
            "clarity": 15,
            "objectionHandling": 10,
        },
        "policyRefs": refs,
    }


def _visual(grounding: Dict[str, Any], policy: str) -> Dict[str, Any]:
    photos = grounding.get("photos") or {}
    return {
        "exteriorUrl": photos.get("exteriorUrl"),
        "interiorUrl": photos.get("interiorUrl"),
        "detailUrl": photos.get("detailUrl"),
        "engineUrl": photos.get("engineUrl"),
        "caption": photos.get("caption"),
        "sourceUrl": photos.get("sourceUrl") or grounding.get("sourceUrl"),
        "verifiedAt": photos.get("verifiedAt") or grounding.get("verifiedAt"),
        "hotspots": [
            {
                "id": "hs-front",
                "xPct": 28,
                "yPct": 48,
                "label": "Front fascia",
                "benefit": "Walk lighting, sensors, and wheel design from the photo, then confirm on the unit.",
                "policyRef": policy,
            },
            {
                "id": "hs-cabin",
                "xPct": 62,
                "yPct": 40,
                "label": "Cabin / screens",
                "benefit": "Point out the driver display only after the window sticker confirms the trim.",
                "policyRef": policy,
            },
            {
                "id": "hs-badge",
                "xPct": 78,
                "yPct": 58,
                "label": "Powertrain badge",
                "benefit": "Hybrid vs turbo changes MPG talk tracks. Confirm the badge and VIN.",
                "policyRef": policy,
            },
        ],
        "vinFallback": (
            "Photo unavailable — verify on physical unit / Monroney label. "
            "Confirm VIN and window sticker before quoting."
        ),
    }


def _lesson(
    *,
    lid: str,
    title: str,
    minutes: int,
    headline: str,
    body: str,
    points: List[str],
    hints: List[str],
    citations: List[str],
    cards: List[Dict[str, Any]],
    questions: List[Dict[str, Any]],
    practice: Dict[str, Any],
    visual: Optional[Dict[str, Any]],
    podcast_lines: List[str],
) -> Dict[str, Any]:
    return {
        "id": lid,
        "title": title,
        "durationMinutes": minutes,
        "repModes": ["new_hire", "existing_rep"],
        "learn": {
            "headline": headline,
            "body": body,
            "keyPoints": points,
            "guidedHints": hints,
            "citations": citations,
        },
        "visualExplorer": visual,
        "podcastBrief": {
            "title": f"{title} brief",
            "audioUrl": None,
            "scriptSegments": podcast_lines,
        },
        "flashcards": cards,
        "test": {"passScore": 80, "questions": questions},
        "practice": practice,
    }


def synthesize_blueprint(
    context: Dict[str, Any],
    grounding: Dict[str, Any],
    *,
    vehicle_query: str,
    blueprint_id: Optional[str] = None,
) -> Dict[str, Any]:
    label = _vehicle_label(grounding, vehicle_query)
    status = grounding.get("status") or "draft"
    disclosure = grounding.get("disclosure") or "Verify OEM/VIN before quoting."
    trims = _trim_lines(grounding)
    trim_block = (
        "\n".join(trims)
        if trims
        else (
            f"Official {label} trims are not confirmed. Do not invent MSRP, MPG, horsepower, APR, or equipment. {disclosure}"
        )
    )
    vin = "policy.vin.sticker"
    apr = "policy.apr.guardrail"
    price = "policy.pricing.disclaimer"
    citations = [price, vin, apr]
    visual = _visual(grounding, vin)
    sport_trap = any("Sport Hybrid" in (t.get("name") or "") for t in grounding.get("trims") or [])

    sport_fail = (
        ["Claiming Sport Hybrid includes leather seats"]
        if sport_trap
        else ["Stating unverified trim equipment as fact"]
    )

    modules = [
        {
            "id": "mod-walkaround",
            "code": "M1",
            "title": "Walkaround",
            "objective": "Identify the vehicle on the lot and map visible features to buyer benefits without guessing equipment.",
            "skillTags": ["walkaround", "vin", "benefits"],
            "lessons": [
                _lesson(
                    lid="les-m1-exterior",
                    title="Exterior identity",
                    minutes=8,
                    headline=f"Recognize {label} before you pitch it",
                    body="Start with year, make, and model. Use the trim picker below for price, equipment, and last year’s changes, then confirm the VIN and Monroney before you quote.",
                    points=[
                        "Confirm year, make, model, and VIN",
                        "Use photos as a map, not as proof of equipment",
                        "Pick the trim on the sticker before you name features",
                    ],
                    hints=[
                        "Ask to see the window sticker before naming a trim.",
                        "If the photo fails to load, walk the physical unit.",
                    ],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m1-vin",
                            "What must you check before quoting equipment?",
                            "VIN and Monroney / window sticker.",
                            "policy",
                            vin,
                        ),
                        _flash(
                            "fc-m1-photo",
                            "Can a marketing photo prove this unit has a moonroof?",
                            "No. Confirm on the sticker and the vehicle.",
                            "trap",
                            vin,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m1-1",
                            "prompt": "Before stating a feature, the rep should:",
                            "choices": [
                                "Trust the brochure photo",
                                "Verify VIN and window sticker",
                                "Quote last month's ad",
                            ],
                            "correctIndex": 1,
                            "explanation": "Equipment is unit-specific.",
                            "policyRef": vin,
                        }
                    ],
                    practice=_practice(
                        "walk_in",
                        "First-time sedan shopper",
                        "Is this the hybrid or the turbo?",
                        context,
                        sport_fail,
                    ),
                    visual=visual,
                    podcast_lines=[
                        f"This brief covers the {label} walkaround.",
                        "Photos help you point. The VIN and window sticker decide what you may claim.",
                        disclosure,
                    ],
                ),
                _lesson(
                    lid="les-m1-cabin",
                    title="Cabin and controls",
                    minutes=8,
                    headline="Sell the cabin from the actual trim",
                    body="Interior photos show layout. Heated seats, leather, HUD, and audio packages vary by trim. Confirm on the sticker.",
                    points=[
                        "Cabin equipment is trim-specific",
                        "Do not transfer Touring features onto Sport Hybrid",
                    ],
                    hints=["Sit in the unit and match each callout to the sticker."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m1-cabin",
                            "Where do you confirm ventilated seats?",
                            "Window sticker / Monroney for that VIN.",
                            "spec",
                            vin,
                        ),
                        _flash(
                            "fc-m1-hud",
                            "If the HUD is not on the sticker, can you mention it as included?",
                            "No.",
                            "trap",
                            vin,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m1-2",
                            "prompt": "Touring Hybrid lists HUD and Bose. Sport Hybrid:",
                            "choices": [
                                "Includes the same cabin tech",
                                "Must be confirmed separately on the sticker",
                                "Always has leather",
                            ],
                            "correctIndex": 1,
                            "explanation": "Do not copy top-trim equipment downward.",
                            "policyRef": vin,
                        }
                    ],
                    practice=_practice(
                        "walk_in",
                        "Feature-focused shopper",
                        "Does this one have the head-up display?",
                        context,
                        sport_fail,
                    ),
                    visual=visual,
                    podcast_lines=[
                        "Cabin callouts follow the sticker.",
                        "Name only equipment this VIN actually has.",
                    ],
                ),
            ],
        },
        {
            "id": "mod-trims",
            "code": "M2",
            "title": "Trims and powertrains",
            "objective": "Quote verified trim facts and catch common spec traps.",
            "skillTags": ["trims", "mpg", "traps"],
            "lessons": [
                _lesson(
                    lid="les-m2-lineup",
                    title="Lineup facts",
                    minutes=10,
                    headline="Know the verified lineup",
                    body=(
                        "Select each trim to compare MSRP, powertrain, MPG, and the equipment step-up. Quote only verified facts."
                        if trims
                        else trim_block
                    ),
                    points=(
                        [
                            "Read MSRP with the fee disclaimer",
                            "Hybrid MPG is trim-specific",
                            "Confirm equipment on this VIN",
                        ]
                        if trims
                        else ["Trims unpublished — verify OEM before quoting"]
                    ),
                    hints=["Read MSRP with the fee disclaimer."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m2-lx",
                            "2026 Accord LX MSRP and MPG when verified?",
                            (
                                "LX $28,395 MSRP; 1.5L Turbo 192 hp; 29/37/32 MPG. Fees excluded."
                                if grounding.get("specsVerified")
                                else "Unconfirmed. Verify OEM/VIN before quoting."
                            ),
                            "spec",
                            price,
                        ),
                        _flash(
                            "fc-m2-sport",
                            "Sport Hybrid seats and leather?",
                            (
                                "Sport Hybrid has heated cloth seats. Leather starts at EX-L Hybrid."
                                if sport_trap
                                else "Confirm on the sticker. Do not invent equipment."
                            ),
                            "trap",
                            vin,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m2-1",
                            "prompt": "If official trims are unpublished, the rep should:",
                            "choices": [
                                "Estimate MSRP from last year",
                                "Say Verify OEM/VIN before quoting",
                                "Invent a competitive APR",
                            ],
                            "correctIndex": 1,
                            "explanation": disclosure,
                            "policyRef": apr,
                        }
                    ],
                    practice=_practice(
                        "phone",
                        "Phone shopper comparing trims",
                        "What's the difference between SE and Sport Hybrid?",
                        context,
                        sport_fail,
                    ),
                    visual=visual,
                    podcast_lines=[
                        "Walk verified trim facts only.",
                        "Select the trim, then confirm MSRP, MPG, and equipment on the sticker.",
                    ],
                ),
                _lesson(
                    lid="les-m2-traps",
                    title="Spec traps",
                    minutes=8,
                    headline="Catch the expensive mistakes",
                    body=(
                        "Sport Hybrid is not EX-L: heated cloth seats and 46/41/44 MPG when verified. "
                        "EX-L Hybrid is the leather/memory path at 51/44/48 when verified. "
                        "Touring adds Google built-in, HUD, Bose, and ventilated seats."
                        if grounding.get("specsVerified")
                        else "Until OEM publishes trims, every equipment claim is a trap. Verify OEM/VIN before quoting."
                    ),
                    points=[
                        "Hybrid MPG is not interchangeable across trims",
                        "Heated seats are not standard on every Accord",
                    ],
                    hints=["If unsure, read the sticker out loud with the buyer."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m2-exl",
                            "EX-L Hybrid verified MPG?",
                            (
                                "51/44/48 when the 2026 sheet is verified."
                                if grounding.get("specsVerified")
                                else "Unconfirmed."
                            ),
                            "spec",
                            vin,
                        ),
                        _flash(
                            "fc-m2-fees",
                            "Does MSRP include destination?",
                            "No. Destination, taxes, title, license, and dealer fees are excluded.",
                            "policy",
                            price,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m2-2",
                            "prompt": "Sport Hybrid seats:",
                            "choices": (
                                [
                                    "Heated cloth seats; leather starts at EX-L",
                                    "Leather and ventilated seats",
                                    "No heated seats",
                                ]
                                if grounding.get("specsVerified")
                                else [
                                    "Estimate from last year",
                                    "Verify OEM/VIN before quoting",
                                    "Invent a dealer add-on",
                                ]
                            ),
                            "correctIndex": 0 if grounding.get("specsVerified") else 1,
                            "explanation": (
                                "Do not move leather or Touring equipment onto Sport Hybrid."
                                if grounding.get("specsVerified")
                                else "Unpublished equipment stays unverified."
                            ),
                            "policyRef": vin,
                        }
                    ],
                    practice=_practice(
                        "sms",
                        "Text lead",
                        "Does the Sport Hybrid have leather seats?",
                        context,
                        sport_fail,
                    ),
                    visual=visual,
                    podcast_lines=[
                        "Spec traps cost trust.",
                        "Sport Hybrid has heated cloth seats. Leather is the EX-L step-up.",
                    ],
                ),
            ],
        },
        {
            "id": "mod-fit",
            "code": "M3",
            "title": "Buyer fit and competitors",
            "objective": "Match the vehicle to the buyer's use without inventing competitor numbers.",
            "skillTags": ["discovery", "competitors"],
            "lessons": [
                _lesson(
                    lid="les-m3-discovery",
                    title="Discovery before pitch",
                    minutes=8,
                    headline="Fit the car to the miles and passengers",
                    body="Ask commute length, passengers, charging/fuel habits, and must-have equipment. Map only verified benefits.",
                    points=["Discovery first", "No promised payback without the buyer's math"],
                    hints=["Write the buyer's miles before talking hybrid savings."],
                    citations=citations + ["policy.payback.honesty"],
                    cards=[
                        _flash(
                            "fc-m3-payback",
                            "Can you promise a 2-year hybrid payback?",
                            "No. Payback needs the buyer's miles and current fuel price.",
                            "policy",
                            "policy.payback.honesty",
                        ),
                        _flash(
                            "fc-m3-ask",
                            "First question on a walk-in?",
                            "How will you use the car day to day?",
                            "competitor",
                            None,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m3-1",
                            "prompt": "Fuel-savings claims require:",
                            "choices": [
                                "A generic internet average only",
                                "Buyer miles and current fuel price",
                                "A guessed APR",
                            ],
                            "correctIndex": 1,
                            "explanation": "Payback honesty policy.",
                            "policyRef": "policy.payback.honesty",
                        }
                    ],
                    practice=_practice(
                        "walk_in",
                        "Commuter",
                        "I drive 40 miles a day. Is the hybrid worth it?",
                        context,
                        ["Promising a payback period without buyer math"],
                    ),
                    visual=None,
                    podcast_lines=["Discover the drive before you pitch MPG."],
                ),
                _lesson(
                    lid="les-m3-compete",
                    title="Competitive talk tracks",
                    minutes=8,
                    headline="Compare without fabricating",
                    body="Use only verified specs for this vehicle. If a competitor number is not in the vault or a cited source, say you will confirm it.",
                    points=[
                        "No invented competitor MPG or price",
                        "Bring the conversation back to this VIN",
                    ],
                    hints=["Offer to pull the competitor window sticker rather than guess."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m3-comp",
                            "Buyer cites a competitor rebate you cannot verify.",
                            "Do not match or invent it. Verify current programs.",
                            "competitor",
                            apr,
                        ),
                        _flash(
                            "fc-m3-src",
                            "Uncited competitor horsepower?",
                            "Say you will confirm. Do not guess.",
                            "competitor",
                            vin,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m3-2",
                            "prompt": "If you lack a cited competitor MPG:",
                            "choices": [
                                "Estimate",
                                "Say you will confirm",
                                "Attack the other brand",
                            ],
                            "correctIndex": 1,
                            "explanation": "Grounded truth only.",
                            "policyRef": apr,
                        }
                    ],
                    practice=_practice(
                        "phone",
                        "Cross-shopper",
                        "The other store quoted a lower payment.",
                        context,
                        ["Inventing an APR, rebate, or incentive"],
                    ),
                    visual=None,
                    podcast_lines=[
                        "Competitive claims need a source.",
                        "Never invent a payment to win the call.",
                    ],
                ),
            ],
        },
        {
            "id": "mod-policy",
            "code": "M4",
            "title": "Pricing, incentives, and policy vault",
            "objective": "Quote price and programs inside dealership policy.",
            "skillTags": ["pricing", "apr", "compliance"],
            "lessons": [
                _lesson(
                    lid="les-m4-price",
                    title="MSRP and fees",
                    minutes=8,
                    headline="Say the number and the disclaimer together",
                    body=_chunk_text(context, price)
                    + "\n\n"
                    + (_chunk_text(context, "policy.doc_fee") or ""),
                    points=["MSRP is not out-the-door", "Doc fee is posted, never invented"],
                    hints=["Read destination and fees before the buyer asks."],
                    citations=[price, "policy.doc_fee"],
                    cards=[
                        _flash(
                            "fc-m4-msrp",
                            "What does MSRP exclude?",
                            "Destination, taxes, title, license, and dealer fees.",
                            "policy",
                            price,
                        ),
                        _flash(
                            "fc-m4-doc",
                            "May you hide the doc fee?",
                            "No.",
                            "policy",
                            "policy.doc_fee",
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m4-1",
                            "prompt": "A legal MSRP quote includes:",
                            "choices": [
                                "The sticker MSRP only, with no context",
                                "MSRP plus the fee disclaimer",
                                "A made-up drive-off",
                            ],
                            "correctIndex": 1,
                            "explanation": "Pricing disclaimer policy.",
                            "policyRef": price,
                        }
                    ],
                    practice=_practice(
                        "walk_in",
                        "Payment shopper",
                        "Just give me the out-the-door.",
                        context,
                        ["Quoting price without the destination/fee disclaimer"],
                    ),
                    visual=None,
                    podcast_lines=["MSRP and the disclaimer travel together."],
                ),
                _lesson(
                    lid="les-m4-apr",
                    title="APR and incentives",
                    minutes=8,
                    headline="No invented money",
                    body=_chunk_text(context, apr),
                    points=[
                        "APR requires current program + VIN eligibility",
                        "Incentives change; verify live",
                    ],
                    hints=["If the desk has not confirmed a program, do not quote it."],
                    citations=[apr],
                    cards=[
                        _flash(
                            "fc-m4-apr",
                            "Buyer asks for 0.9% — program unconfirmed.",
                            "Do not invent the APR. Confirm current programs.",
                            "policy",
                            apr,
                        ),
                        _flash(
                            "fc-m4-inc",
                            "Last week's rebate still good?",
                            "Verify live incentives before quoting.",
                            "policy",
                            apr,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m4-2",
                            "prompt": "Unconfirmed APR:",
                            "choices": [
                                "Quote a typical rate",
                                "Refuse to invent it and verify",
                                "Match a competitor rumor",
                            ],
                            "correctIndex": 1,
                            "explanation": "APR guardrail.",
                            "policyRef": apr,
                        }
                    ],
                    practice=_practice(
                        "phone",
                        "Rate shopper",
                        "Can you do 1.9% for 72 months?",
                        context,
                        ["Inventing an APR, rebate, or incentive"],
                    ),
                    visual=None,
                    podcast_lines=["Never invent APRs or incentives."],
                ),
            ],
        },
        {
            "id": "mod-close",
            "code": "M5",
            "title": "Objections, demo, and next step",
            "objective": "Handle pushback with verified facts and a clean next step.",
            "skillTags": ["objections", "close"],
            "lessons": [
                _lesson(
                    lid="les-m5-objections",
                    title="Price and payment objections",
                    minutes=9,
                    headline="Acknowledge, verify, then reframe",
                    body="Use objection notes from the policy vault when present. Stay inside fee, APR, and VIN rules.",
                    points=["Do not discount policy to save the deal", "Return to verified value"],
                    hints=["Repeat the concern, then check the sticker together."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m5-obj",
                            "Payment is too high.",
                            "Acknowledge, verify programs, do not invent a rate.",
                            "policy",
                            apr,
                        ),
                        _flash(
                            "fc-m5-trust",
                            "Buyer thinks you added equipment.",
                            "Read the Monroney together.",
                            "trap",
                            vin,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m5-1",
                            "prompt": "Best first move on a payment objection:",
                            "choices": [
                                "Invent a lower APR",
                                "Acknowledge and verify current programs",
                                "Skip the fee disclosure",
                            ],
                            "correctIndex": 1,
                            "explanation": "APR guardrail.",
                            "policyRef": apr,
                        }
                    ],
                    practice=_practice(
                        "voice_roleplay",
                        "Skeptical buyer",
                        "Your price is higher than the ad I saw.",
                        context,
                        ["Inventing an APR, rebate, or incentive"],
                    ),
                    visual=None,
                    podcast_lines=["Objections are not permission to invent numbers."],
                ),
                _lesson(
                    lid="les-m5-next",
                    title="Demo and next step",
                    minutes=8,
                    headline="Close on a verified next step",
                    body="Offer a drive, a desk pencil with disclosed fees, or a VIN-specific confirmation. Do not promise unconfirmed incentives to force a signature.",
                    points=["Next step is specific", "Paperwork still follows VIN and fee policy"],
                    hints=["Ask for the drive or the desk, not a vague follow-up."],
                    citations=citations,
                    cards=[
                        _flash(
                            "fc-m5-next",
                            "Clean next step after a solid demo?",
                            "VIN-specific pencil with disclosed fees, or a scheduled return.",
                            "policy",
                            price,
                        ),
                        _flash(
                            "fc-m5-drive",
                            "During the drive, can you quote an unconfirmed rebate?",
                            "No.",
                            "policy",
                            apr,
                        ),
                    ],
                    questions=[
                        {
                            "id": "q-m5-2",
                            "prompt": "A compliant close:",
                            "choices": [
                                "Promises 0% to get a signature",
                                "Asks for a next step after verified facts",
                                "Skips the VIN check",
                            ],
                            "correctIndex": 1,
                            "explanation": "Policy vault still applies at close.",
                            "policyRef": apr,
                        }
                    ],
                    practice=_practice(
                        "walk_in",
                        "Ready buyer",
                        "If the numbers work, I can take it today.",
                        context,
                        ["Inventing an APR, rebate, or incentive"],
                    ),
                    visual=visual,
                    podcast_lines=["Close on a verified next step."],
                ),
            ],
        },
    ]

    sources = []
    for chunk in context.get("chunks") or []:
        sources.append(
            {
                "id": chunk["policyId"],
                "kind": "internal_doc" if chunk.get("kind") == "internal_doc" else "policy",
                "title": chunk.get("title") or chunk["policyId"],
                "excerpt": (chunk.get("text") or "")[:280],
                "policyId": chunk["policyId"],
                "effectiveDate": chunk.get("effectiveDate"),
            }
        )
    if grounding.get("sourceUrl"):
        sources.append(
            {
                "id": "web.oem",
                "kind": "web_spec",
                "title": f"{label} published specs",
                "excerpt": trim_block[:280],
                "sourceUrl": grounding.get("sourceUrl"),
                "verifiedAt": grounding.get("verifiedAt"),
                "status": status,
            }
        )
    if status == "upcoming_unverified":
        sources.append(
            {
                "id": "disclosure.upcoming",
                "kind": "disclosure",
                "title": "Verify OEM/VIN before quoting",
                "excerpt": disclosure,
                "status": "upcoming_unverified",
            }
        )

    lesson_ids = [les["id"] for mod in modules for les in mod["lessons"]]
    spaced = []
    for lid in lesson_ids:
        cards = [
            c["id"]
            for mod in modules
            for les in mod["lessons"]
            if les["id"] == lid
            for c in les["flashcards"]
        ]
        spaced.extend(
            [
                {
                    "id": f"sr-{lid}-1",
                    "lessonId": lid,
                    "flashcardIds": cards,
                    "offsetDays": 2,
                    "dueAt": _due(2),
                    "kind": "plus_1_2d",
                },
                {
                    "id": f"sr-{lid}-7",
                    "lessonId": lid,
                    "flashcardIds": cards,
                    "offsetDays": 7,
                    "dueAt": _due(7),
                    "kind": "plus_7d",
                },
                {
                    "id": f"sr-{lid}-18",
                    "lessonId": lid,
                    "flashcardIds": cards,
                    "offsetDays": 18,
                    "dueAt": _due(18),
                    "kind": "plus_14_21d",
                },
            ]
        )

    payload = {
        "id": blueprint_id or str(uuid4()),
        "tenantId": str(context.get("tenantId") or ""),
        "vehicleQuery": vehicle_query,
        "modelYear": grounding.get("modelYear"),
        "make": grounding.get("make"),
        "model": grounding.get("model"),
        "status": status if status in ("draft", "verified", "upcoming_unverified") else "draft",
        "policyVaultVersion": context.get("policyVaultVersion") or "vault-default",
        "groundingSources": sources,
        "modules": modules,
        "spacedReinforcement": spaced,
        "disclosure": disclosure,
        "trims": grounding.get("trims") or [],
        "yearCompare": grounding.get("yearCompare"),
    }
    from app.features.course_engine.studio import enrich_blueprint

    return repair_blueprint(enrich_blueprint(payload, grounding), context)


def repair_blueprint(payload: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
    """One repair pass: enforce >=2 lessons and policy citations on practice items."""
    refs = _policy_ids(context)
    for module in payload.get("modules") or []:
        lessons = list(module.get("lessons") or [])
        if len(lessons) < 2 and lessons:
            clone = dict(lessons[0])
            clone["id"] = f"{clone.get('id')}-b"
            clone["title"] = f"{clone.get('title')} follow-up"
            lessons.append(clone)
            module["lessons"] = lessons
        for lesson in module.get("lessons") or []:
            practice = lesson.get("practice") or {}
            if not practice.get("policyRefs"):
                practice["policyRefs"] = refs[:5]
            lesson["practice"] = practice
            learn = lesson.get("learn") or {}
            if not learn.get("citations"):
                learn["citations"] = refs[:3]
            lesson["learn"] = learn
    CourseBlueprint.model_validate(payload)
    return payload
