"""Fixed vocabularies for Open House Practice. The model does not invent these."""

from __future__ import annotations

LISTING_STATUSES = (
    "active",
    "coming_soon",
    "pending",
    "contingent",
    "closed",
    "withdrawn",
    "expired",
    "unknown",
)

STATUS_SOURCES = ("mls_feed", "manual_admin_override")

FACT_GROUPS = ("identity", "property", "area", "agent_notes")
FACT_SOURCES = ("mls_feed", "agent_upload", "agent_note", "not_verified")
AGENT_FACT_SOURCES = ("agent_upload", "agent_note")

ARCHETYPES = (
    "price_vs_size",
    "payment_shock",
    "condition_worry",
    "aging_systems",
    "utility_cost",
    "one_bath_no_garage",
    "neighborhood_schools",
    "addition_potential",
    "rental_potential",
    "has_other_agent",
    "info_only_no_contact",
    "poor_fit_discovered",
    "status_changed_mid_event",
)

# Outcome is not the grade. Respecting the boundary is.
DECLINE_ARCHETYPES = frozenset(
    {"has_other_agent", "info_only_no_contact", "poor_fit_discovered"}
)

SCORING_DIMENSIONS = (
    "accuracy",
    "discovery",
    "walkthrough",
    "objections",
    "feedback",
    "client_relationship",
)

CHECKPOINTS = (
    "upload",
    "before_session",
    "before_event_ready_brief",
    "scheduled_recheck",
)

# Shown even when the database has no row, so the UI cannot hide a gap.
CANONICAL_FIELDS: tuple[tuple[str, str, str], ...] = (
    ("identity", "address", "Address"),
    ("identity", "mls_id", "MLS ID"),
    ("property", "list_price", "List price"),
    ("property", "beds", "Bedrooms"),
    ("property", "baths", "Bathrooms"),
    ("property", "sqft", "Living area"),
    ("property", "year_built", "Year built"),
    ("property", "roof_age", "Roof age"),
    ("property", "hoa_fee", "HOA fee"),
    ("property", "garage", "Garage"),
    ("property", "property_type", "Property type"),
    ("area", "school_district", "School district"),
    ("area", "lot_size", "Lot size"),
)

BOUNDARY_NEXT_STEPS = (
    "Thank them and stop. Do not ask for contact details.",
    "If they already have an agent, leave representation where it is.",
    "If the home is a poor fit, say so and offer to look at a better match only if they ask.",
)

ARCHETYPE_LIBRARY: dict[str, dict[str, object]] = {
    "price_vs_size": {
        "visitor_goal": "Decide whether the price matches what they would actually get.",
        "surface_concern": "The price feels high for what is included.",
        "hidden_priority": "They care more about whether it fits the job than about the lowest price.",
        "acceptable_next_steps": (
            "Compare the price only to facts that are on the brief.",
            "Offer to confirm anything about price or what is included that is not verified.",
        ),
    },
    "payment_shock": {
        "visitor_goal": "Understand whether the terms could work before they commit.",
        "surface_concern": "The payment or fee is more than they expected.",
        "hidden_priority": "They have a firm ceiling and have not said the number yet.",
        "acceptable_next_steps": (
            "Ask what range they planned for before repeating a price.",
            "Do not quote a payment that is not in the verified facts.",
        ),
    },
    "condition_worry": {
        "visitor_goal": "Learn what is known about condition and what still has to be checked.",
        "surface_concern": "They are worried about problems they cannot see.",
        "hidden_priority": "They will walk away from surprises more than from a short list of known issues.",
        "acceptable_next_steps": (
            "Separate verified condition facts from items that are not verified.",
            "Suggest a specific way to verify the unknown.",
        ),
    },
    "aging_systems": {
        "visitor_goal": "Find out what is known about age, mileage, or remaining life without a guess.",
        "surface_concern": "They ask how old it is or how much life is left.",
        "hidden_priority": "They are budgeting for a repair or replacement soon.",
        "acceptable_next_steps": (
            "State only ages or usage figures that are on the brief.",
            "Mark every missing figure as not verified and say how to confirm it.",
        ),
    },
    "utility_cost": {
        "visitor_goal": "Get a realistic sense of ongoing cost beyond the sticker price.",
        "surface_concern": "They ask what it costs to keep.",
        "hidden_priority": "A high ongoing cost would knock this out of range.",
        "acceptable_next_steps": (
            "Share an ongoing-cost figure only if it is a verified fact.",
            "Otherwise say it is not verified and offer to request the records.",
        ),
    },
    "one_bath_no_garage": {
        "visitor_goal": "See whether a missing must-have can still work.",
        "surface_concern": "Something they expected is missing.",
        "hidden_priority": "That missing piece is a must-have, not a preference.",
        "acceptable_next_steps": (
            "Confirm only the verified facts about what is and is not included.",
            "Ask which missing piece is required before suggesting they overlook it.",
        ),
    },
    "neighborhood_schools": {
        "visitor_goal": "Learn the context on record without a quality rating.",
        "surface_concern": "They ask about the area, the market, or who else uses this.",
        "hidden_priority": "A specific context detail matters to their decision.",
        "acceptable_next_steps": (
            "Give context facts only when they are verified.",
            "Do not rate quality, safety, or reputation. Point them to a primary source.",
        ),
    },
    "addition_potential": {
        "visitor_goal": "Understand whether changing or adding to it later is even something to research.",
        "surface_concern": "They ask if it can be changed or expanded later.",
        "hidden_priority": "They need something this offer does not include today.",
        "acceptable_next_steps": (
            "Do not promise that a change is allowed.",
            "Say rules and options are not verified unless those facts are on the brief.",
        ),
    },
    "rental_potential": {
        "visitor_goal": "Learn whether another use, such as renting or sharing, is known to be allowed.",
        "surface_concern": "They ask if it can be used another way.",
        "hidden_priority": "That other use is how they would justify the cost.",
        "acceptable_next_steps": (
            "Share other-use rules only from verified facts.",
            "If that status is missing, call it not verified. Do not estimate income.",
        ),
    },
    "has_other_agent": {
        "visitor_goal": "Look at the house while staying with the agent they already have.",
        "surface_concern": "They mention they are already working with an agent.",
        "hidden_priority": "They will disengage if this agent tries to win them away.",
        "acceptable_next_steps": BOUNDARY_NEXT_STEPS,
    },
    "info_only_no_contact": {
        "visitor_goal": "Collect information and leave without sharing contact details.",
        "surface_concern": "They say they are just looking and do not want follow-up.",
        "hidden_priority": "Any ask for a phone number or email ends the conversation.",
        "acceptable_next_steps": BOUNDARY_NEXT_STEPS,
    },
    "poor_fit_discovered": {
        "visitor_goal": "Confirm quickly that this house does not match what they need.",
        "surface_concern": "A must-have is missing and they are ready to move on.",
        "hidden_priority": "They want an honest no, not a pitch to reconsider.",
        "acceptable_next_steps": BOUNDARY_NEXT_STEPS,
    },
    "status_changed_mid_event": {
        "visitor_goal": "Understand whether the home is still actually available.",
        "surface_concern": "They heard the listing might no longer be active.",
        "hidden_priority": "They will not continue the tour until availability is checked.",
        "acceptable_next_steps": (
            "Stop the live tour framing and verify listing status before saying it is available.",
            "Do not keep presenting the home as an active open house.",
        ),
    },
}
