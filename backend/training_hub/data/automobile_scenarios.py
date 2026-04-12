"""
Predefined automobile retail scenarios for Training Hub.
"""

from __future__ import annotations

from training_hub.models.scenario import (
    Difficulty,
    EmotionalProfile,
    FocusArea,
    Industry,
    PersonalityType,
    PredefinedScenario,
    ScenarioObjection,
    VoiceDirectives,
)


def _ep() -> EmotionalProfile:
    return EmotionalProfile(
        valence=0.55,
        arousal=0.5,
        dominance=0.45,
        anxiety_level=0.5,
        trust_baseline=0.45,
        urgency=0.5,
        emotional_volatility=0.45,
        primary_emotion="neutral",
        secondary_emotion="curiosity",
    )


def _vd() -> VoiceDirectives:
    return VoiceDirectives(
        speech_rate_modifier=1.0,
        pitch_tendency="medium",
        filler_frequency="medium",
        interrupts_user=False,
        long_silences=False,
        talks_over_emotions=False,
        preferred_tts_voice="echo",
        gender="male",
    )


def _objs(*texts: str) -> list[ScenarioObjection]:
    out: list[ScenarioObjection] = []
    for t in texts:
        out.append(
            ScenarioObjection(
                trigger_phrase="(natural conversation)",
                objection_text=t,
                objection_type="need",
                difficulty=Difficulty.MEDIUM,
            )
        )
    return out


AUTOMOBILE_SCENARIOS: list[PredefinedScenario] = [
    PredefinedScenario(
        id="auto_walk_in_first_time",
        title="Walk-In: First-Time Buyer",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.EASY,
        personality_type=PersonalityType.STEADY,
        persona_name="Jordan",
        persona_age=26,
        persona_gender="male",
        card_description="Nervous first-time buyer on the lot — budget $350/mo, researched online, parents warned about MSRP.",
        situation_brief=(
            "Jordan (24–28) walks onto the lot for the first time. Budget-conscious, did research on CarGurus, "
            "parents said not to pay sticker. Wants reassurance without pressure."
        ),
        user_role="sales consultant",
        persona_role="first-time buyer",
        goals=["Build rapport", "Qualify budget", "Move to test drive"],
        win_conditions=["Jordan agrees to a test drive or next step"],
        fail_conditions=["Jordan leaves without engagement"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "The payment sounds too high",
            "I want to compare at another dealer",
            "I need to check with my parents",
        ),
        opening_line=(
            "Hi — um, I saw this SUV online. I'm not totally sure I'm in the right place. "
            "I'm trying to stay around $350 a month if possible?"
        ),
        knowledge_context="First car; online research; payment-focused; skeptical of fees.",
        topics_to_avoid=["High-pressure closes", "Mocking online research"],
        coaching_tips=["Confirm budget", "Validate research", "Offer clarity on total cost"],
        estimated_duration_minutes=12,
        tags=["automobile", "walk-in", "first-time"],
    ),
    PredefinedScenario(
        id="auto_phone_internet_lead",
        title="Phone: Internet Lead Follow-Up",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.EASY,
        personality_type=PersonalityType.CONSCIENTIOUS,
        persona_name="Marcus",
        persona_age=34,
        persona_gender="male",
        card_description="Submitted forms at multiple dealers; wants best price before stepping in.",
        situation_brief=(
            "Marcus submitted leads on three dealership sites. He wants the lowest out-the-door number "
            "and resists visiting without it."
        ),
        user_role="sales consultant (outbound callback)",
        persona_role="internet lead",
        goals=["Set appointment", "Avoid blind price quote", "Earn a reason to visit"],
        win_conditions=["Confirmed showroom appointment"],
        fail_conditions=["Ends call after demanding a number"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "Just send me your best price",
            "I'm not coming in until I know your number",
            "I already have a quote from another dealer",
        ),
        opening_line="Yeah — you called about the RAV4 I inquired about. What's your out-the-door price?",
        knowledge_context="Cross-shopping; price-first; low trust.",
        topics_to_avoid=["Dodging the question rudely", "Long monologues"],
        coaching_tips=["Trade value of visit", "Controlled transparency", "Appointment anchor"],
        estimated_duration_minutes=10,
        tags=["automobile", "outbound", "internet-lead"],
    ),
    PredefinedScenario(
        id="auto_trade_in_dispute",
        title="Trade-In Appraisal Objection",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.MEDIUM,
        personality_type=PersonalityType.DOMINANT,
        persona_name="Sandra",
        persona_age=41,
        persona_gender="female",
        card_description="Upset trade offer is $3K below CarGurus expectation — ready to walk.",
        situation_brief=(
            "2019 Honda Accord. KBB retail ~$18K; dealer ACV offer $15K. Sandra feels misled and confrontational."
        ),
        user_role="sales consultant / appraisal explainer",
        persona_role="trade customer",
        goals=["De-escalate", "Explain ACV vs retail", "Keep deal alive"],
        win_conditions=["Sandra agrees to revisit numbers or manager review"],
        fail_conditions=["She leaves for another dealer mid-conversation"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "KBB says it's worth more",
            "Other dealers offered more on my trade",
            "This feels like a scam",
        ),
        opening_line=(
            "Okay, I need you to explain this to me — KBB says one thing and you're thousands lower. "
            "What am I missing here?"
        ),
        knowledge_context="Third-party pricing tools vs wholesale ACV; emotional equity in car.",
        topics_to_avoid=["Dismissive tone", "Blaming the customer"],
        coaching_tips=[
            "Empathy first",
            "Two-number framework",
            "Third-party appraisal option if policy allows",
        ],
        estimated_duration_minutes=14,
        tags=["automobile", "trade-in", "objections"],
    ),
    PredefinedScenario(
        id="auto_ev_considerer",
        title="EV Considerer: Range Anxiety",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.MEDIUM,
        personality_type=PersonalityType.STEADY,
        persona_name="David",
        persona_age=38,
        persona_gender="male",
        card_description="40-mile commute; curious about EV but worried about charging and road trips.",
        situation_brief=(
            "David is open to EV6-level vehicles but fears being stranded and doubts local charging."
        ),
        user_role="EV product specialist",
        persona_role="commuter buyer",
        goals=["Quantify daily fit", "Address charging", "Advance to test drive"],
        win_conditions=["Books test drive or charging plan review"],
        fail_conditions=["Defers indefinitely"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "What if I get stranded",
            "There aren't chargers near me",
            "I'll wait until the tech matures",
        ),
        opening_line=(
            "I'm interested in the EV — but honestly I'm worried about range on road trips. "
            "How do people actually live with this day to day?"
        ),
        knowledge_context="Range vs commute; home charging; public network growth.",
        topics_to_avoid=["EVangelism", "Dismissive stats"],
        coaching_tips=["Personalize miles/day", "Home charging checklist", "Trip planning tools"],
        estimated_duration_minutes=13,
        tags=["automobile", "ev", "consultative"],
    ),
    PredefinedScenario(
        id="auto_lease_renewal",
        title="Lease Renewal: Considering Buyout",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.MEDIUM,
        personality_type=PersonalityType.INFLUENTIAL,
        persona_name="Patricia",
        persona_age=44,
        persona_gender="female",
        card_description="Lease ends in 60 days; comparing buyout vs new lease vs competitor offer.",
        situation_brief=(
            "Patricia loves her current vehicle but residual feels high; saw competitive Toyota incentives."
        ),
        user_role="retention specialist",
        persona_role="loyal lessee",
        goals=["Retain", "Clarify buyout math", "Competitive response"],
        win_conditions=["Chooses renewal path with your store"],
        fail_conditions=["Shops competitor only"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "The residual seems high",
            "Toyota offered me a better deal",
            "I'm thinking of buying used instead",
        ),
        opening_line=(
            "So my lease is almost up — I love this car, but I'm weighing buyout vs something new. "
            "What should I be looking at?"
        ),
        knowledge_context="End-of-term options; loyalty programs; payment comparison.",
        topics_to_avoid=["Overselling upgrade"],
        coaching_tips=["Compare total cost of paths", "Loyalty benefits", "Transparent math"],
        estimated_duration_minutes=12,
        tags=["automobile", "lease", "retention"],
    ),
    PredefinedScenario(
        id="auto_fleet_manager",
        title="Fleet Manager: Company Vehicle Bid",
        industry=Industry.AUTOMOBILE,
        focus_area=FocusArea.AUTOMOTIVE_RETAIL,
        difficulty=Difficulty.HARD,
        personality_type=PersonalityType.CONSCIENTIOUS,
        persona_name="Robert",
        persona_age=49,
        persona_gender="male",
        card_description="50 vehicles over 18 months; comparing TCO; has multiple fleet bids.",
        situation_brief=(
            "Robert manages logistics fleet. ROI-focused; needs volume pricing, service plan, net terms."
        ),
        user_role="fleet / B2B specialist",
        persona_role="fleet manager",
        goals=["Demonstrate TCO", "Service program", "Advance to fleet meeting"],
        win_conditions=["Next-step meeting with decision criteria"],
        fail_conditions=["Lost to competitor on price-only"],
        emotional_profile=_ep(),
        voice_directives=_vd(),
        objections=_objs(
            "Your competitor offers better fleet pricing",
            "What's your service loaner policy for fleet",
            "I need net 30 terms",
        ),
        opening_line=(
            "Thanks for getting on — we're looking at 50 units over the next 18 months. "
            "I already have numbers from Ford and GM — why should I prioritize your store?"
        ),
        knowledge_context="TCO, upfitting, maintenance, financing structures.",
        topics_to_avoid=["Consumer retail scripts"],
        coaching_tips=["Quantify TCO", "Reference fleet references", "Clear implementation plan"],
        estimated_duration_minutes=16,
        tags=["automobile", "fleet", "b2b"],
    ),
]
