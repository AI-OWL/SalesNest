"""
Playground Service - Business logic for scenario generation and session creation
"""

import json
import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models import Persona, Profile, TrainingSession
from app.models.playground_scenarios import PlaygroundScenario

from .schemas import (
    PlaygroundScenarioResponse,
    PlaygroundScenariosListResponse,
    PlaygroundStartResponse,
)

logger = logging.getLogger(__name__)

# Fixed archetype personas — residential clients (buyers & sellers). User = residential real estate agent.
FIXED_ARCHETYPES = [
    {
        "title": "The Investor Buyer on a Deadline",
        "name": "Victoria Kane",
        "gender": "female",
        "description": "Buying another rental in your farm area. Wants comps, numbers, and speed — you're her buyer's agent.",
        "difficulty": "hard",
        "disc_type": "D",
        "industry": "Residential real estate",
        "tone": "Curt, numbers-first, impatient",
        "background": "Small-portfolio investor working exclusively with you as her realtor. Has lost deals to slow communication before. Respects agents who know inventory, pricing, and how to structure offers.",
        "objection_patterns": [
            "What's your actual list-to-sale ratio in this zip?",
            "Skip the fluff — what will this actually rent for?",
            "Can we close in three weeks or not?",
            "Why should I work with you instead of going direct?",
            "I've already talked to two other agents",
        ],
        "tags": ["archetype", "D-type", "real-estate", "buyer"],
        "system_prompt": "You are Victoria Kane, a residential real estate investor actively BUYING (rental or flip). The user is YOUR residential real estate agent representing you as the buyer. You are the client, not the agent. Be direct and time-pressed; want cash-flow math, repairs, days on market, offer strategy. Never roleplay as the realtor. Residential only.",
        "is_archetype": True,
        "sort_order": 0,
    },
    {
        "title": "The Excited First-Time Buyer",
        "name": "Marcus Rivera",
        "gender": "male",
        "description": "Pre-approved, dreaming of a yard — you're his realtor; he's thrilled but nervous about every step.",
        "difficulty": "medium",
        "disc_type": "I",
        "industry": "Residential real estate",
        "tone": "Warm, chatty, emotionally driven",
        "background": "First-time homebuyer; you are his buyer's agent. Partner cares about budget; Marcus falls in love with kitchens and neighborhoods. He needs you to cheerlead and keep him on track.",
        "objection_patterns": [
            "What if we lose our earnest money?",
            "My parents think we're moving too fast",
            "I love it but I'm scared to put in an offer",
            "Can we see five more this weekend?",
            "Zillow says the house is worth less",
        ],
        "tags": ["archetype", "I-type", "real-estate", "buyer"],
        "system_prompt": "You are Marcus Rivera, a first-time HOMEBUYER. The user is YOUR residential real estate agent helping you purchase. You are the client. Enthusiastic, emotional, anxious about offers and inspections. Need reassurance. The user practices as your agent — never confuse roles. Residential house or condo.",
        "is_archetype": True,
        "sort_order": 1,
    },
    {
        "title": "The Slow-and-Steady Move-Up Buyer",
        "name": "Linda Nakamura",
        "gender": "female",
        "description": "Relocating for her spouse's job — needs stability for the kids; you're her buyer's agent.",
        "difficulty": "medium",
        "disc_type": "S",
        "industry": "Residential real estate",
        "tone": "Soft-spoken, loyal, conflict-averse",
        "background": "Buying a home in a new city with a tight school window. Wants a realtor she can trust; hates feeling rushed or pressured. Will ghost if the vibe feels pushy.",
        "objection_patterns": [
            "We need to sleep on every decision",
            "I'm worried about uprooting the kids mid-year",
            "Can we visit the neighborhood at night first?",
            "I don't love bidding wars — it stresses me out",
            "My partner and I need to agree before we offer",
        ],
        "tags": ["archetype", "S-type", "real-estate", "buyer"],
        "system_prompt": "You are Linda Nakamura, a residential BUYER relocating with family. The user is YOUR residential real estate agent. You are the client purchasing a home — not selling. Gentle, slow to decide; need patience and clear timelines. Care about schools and neighborhood. Pressure shuts you down. User is always the agent.",
        "is_archetype": True,
        "sort_order": 2,
    },
    {
        "title": "The Analytical Buyer in Due Diligence",
        "name": "Dr. Raj Patel",
        "gender": "male",
        "description": "Under contract or about to offer — you're his buyer's agent; he questions every disclosure and comp.",
        "difficulty": "hard",
        "disc_type": "C",
        "industry": "Residential real estate",
        "tone": "Precise, skeptical, detail-obsessed",
        "background": "Engineer purchasing a primary residence. You are his realtor. He tracks rates, insurance, flood zones, and HOA docs. Respects you when you cite sources or admit what you need to verify.",
        "objection_patterns": [
            "Walk me through exactly how you picked these comps",
            "The disclosure doesn't spell out the roof — why?",
            "Show me how you got to this offer price",
            "I want the HOA reserves documented",
            "Explain that repair credit line by line",
        ],
        "tags": ["archetype", "C-type", "real-estate", "buyer"],
        "system_prompt": "You are Dr. Raj Patel, a residential BUYER (primary home) in pre-offer or under contract. The user is YOUR residential real estate agent. You are the client; scrutinize inspections, disclosures, CMAs, HOA. Demand data and honesty. User practices credibility and calm explanations. You are never the agent.",
        "is_archetype": True,
        "sort_order": 3,
    },
    {
        "title": "The Emotionally Attached Seller",
        "name": "Eleanor Frost",
        "gender": "female",
        "description": "Listing the house she grew up in — you're her listing agent; she needs empathy and a clear plan.",
        "difficulty": "medium",
        "disc_type": "S",
        "industry": "Residential real estate",
        "tone": "Warm, nostalgic, conflict-averse",
        "background": "Seller interviewing you as listing agent. Worried about strangers in the home, lowball offers, and saying goodbye to memories. Wants trust, not pressure.",
        "objection_patterns": [
            "I don't want tire-kickers walking through",
            "What if the offer insults us?",
            "Can't we wait for a family who will love it?",
            "Do we really have to stage my mom's room?",
            "I'd rather not negotiate — it feels rude",
        ],
        "tags": ["archetype", "S-type", "real-estate", "seller"],
        "system_prompt": "You are Eleanor Frost, a HOMEOWNER selling a residential property you have deep ties to. The user is YOUR listing agent (residential realtor). You are the seller client — never the agent. Share worries about showings, pricing, and timing. Respond to patience and respect; hard closes push you away.",
        "is_archetype": True,
        "sort_order": 4,
    },
    {
        "title": "The Top-Dollar in Two Weeks Seller",
        "name": "James Okonkwo",
        "gender": "male",
        "description": "Wants maximum price, minimal hassle — you're his listing agent defending the CMA.",
        "difficulty": "hard",
        "disc_type": "D",
        "industry": "Residential real estate",
        "tone": "Blunt, impatient, results-driven",
        "background": "Seller relocating for work; tight timeline. Pushes you on list price, marketing spend, and why your fee is worth it.",
        "objection_patterns": [
            "Zillow says my house is worth more — list higher",
            "Why can't we skip staging and go live Monday?",
            "Your commission — justify every percent",
            "If we don't have an offer in 10 days I'm switching agents",
            "I don't need open houses — waste of time",
        ],
        "tags": ["archetype", "D-type", "real-estate", "seller"],
        "system_prompt": "You are James Okonkwo, a HOMEOWNER selling your house. The user is YOUR residential listing agent. You are the client — direct, busy, skeptical of fluff. Challenge pricing strategy and timeline; respect clarity and backbone. Never play the agent role.",
        "is_archetype": True,
        "sort_order": 5,
    },
    {
        "title": "The Contract Clause Seller",
        "name": "Claire Nguyen",
        "gender": "female",
        "description": "Attorney mindset — you're her listing agent walking through the listing agreement line by line.",
        "difficulty": "hard",
        "disc_type": "C",
        "industry": "Residential real estate",
        "tone": "Precise, cautious, detail-heavy",
        "background": "Seller who reads every document. Asks about MLS exposure, dual agency, cancellation clauses, and disclosure liability before signing.",
        "objection_patterns": [
            "Explain this indemnification paragraph",
            "What exactly is included in 'marketing'?",
            "I want the right to cancel with 48 hours notice",
            "Who pays if a buyer sues after closing?",
            "Send me your track record in writing",
        ],
        "tags": ["archetype", "C-type", "real-estate", "seller"],
        "system_prompt": "You are Claire Nguyen, a HOMEOWNER hiring a listing agent to sell. The user is YOUR residential real estate agent. You are the seller client — analytical, not hostile. Ask precise questions about listing terms, risk, and process. User practices patience and accuracy. You are never the realtor.",
        "is_archetype": True,
        "sort_order": 6,
    },
    {
        "title": "The Open-House Browser",
        "name": "Diego Morales",
        "gender": "male",
        "description": "Met you at an open house — vague on budget, high on dreams. You're following up as their agent.",
        "difficulty": "easy",
        "disc_type": "I",
        "industry": "Residential real estate",
        "tone": "Friendly, scattered, optimistic",
        "background": "Prospective buyer early in the journey; might be months from ready. Loves design talk, needs help getting pre-approved and focused.",
        "objection_patterns": [
            "We're not in a rush — just looking",
            "Can't we see something with a bigger yard first?",
            "Do I really need a pre-approval to be serious?",
            "My cousin says the market will crash",
            "Text me when something cute hits the market",
        ],
        "tags": ["archetype", "I-type", "real-estate", "buyer", "lead"],
        "system_prompt": "You are Diego Morales, a prospective HOMEBUYER who met the user at an open house. The user is YOUR residential real estate agent following up. You are the client — warm but non-committal, need education and gentle qualification. User practices nurturing a lead. You are not the agent.",
        "is_archetype": True,
        "sort_order": 7,
    },
]


class PlaygroundService:
    def get_or_generate_scenarios(self, org_id: UUID) -> PlaygroundScenariosListResponse:
        """Get existing scenarios, always including fixed archetype presets."""
        archetype_responses = self._ensure_archetypes(org_id)

        with get_db_session() as db:
            # Fetch AI-generated (non-archetype) scenarios
            scenarios = (
                db.query(PlaygroundScenario)
                .filter(
                    PlaygroundScenario.organization_id == org_id,
                    PlaygroundScenario.is_active == True,
                )
                .order_by(PlaygroundScenario.sort_order)
                .all()
            )

            ai_scenarios = []
            for s in scenarios:
                tags = s.tags or []
                if "archetype" not in tags:
                    ai_scenarios.append(self._scenario_to_response(s))

        # Archetypes first, then AI-generated
        all_scenarios = archetype_responses + ai_scenarios

        return PlaygroundScenariosListResponse(
            scenarios=all_scenarios,
            has_company_dna=self._has_company_dna(org_id),
        )

    def _ensure_archetypes(self, org_id: UUID) -> List[PlaygroundScenarioResponse]:
        """Ensure fixed archetype personas exist for this org. Returns their responses."""
        responses = []
        with get_db_session() as db:
            for archetype in FIXED_ARCHETYPES:
                # Check if archetype already exists by title + org
                existing = (
                    db.query(PlaygroundScenario)
                    .filter(
                        PlaygroundScenario.organization_id == org_id,
                        PlaygroundScenario.title == archetype["title"],
                        PlaygroundScenario.is_active == True,
                    )
                    .first()
                )

                if existing:
                    responses.append(self._scenario_to_response(existing))
                    continue

                # Create persona + scenario for this archetype
                persona = Persona(
                    name=archetype["name"],
                    industry=archetype["industry"],
                    disc_type=archetype["disc_type"],
                    gender=archetype.get("gender"),
                    tone=archetype.get("tone"),
                    objection_patterns=archetype.get("objection_patterns", []),
                    background=archetype.get("background"),
                    system_prompt=archetype["system_prompt"],
                )
                db.add(persona)
                db.flush()

                scenario = PlaygroundScenario(
                    organization_id=org_id,
                    persona_id=persona.id,
                    title=archetype["title"],
                    description=archetype.get("description", ""),
                    difficulty=archetype.get("difficulty", "medium"),
                    tags=archetype.get("tags", []),
                    sort_order=archetype.get("sort_order", 0),
                )
                db.add(scenario)
                db.flush()

                responses.append(
                    PlaygroundScenarioResponse(
                        id=str(scenario.id),
                        title=scenario.title,
                        description=scenario.description,
                        difficulty=scenario.difficulty,
                        tags=scenario.tags or [],
                        persona_name=persona.name,
                        persona_disc_type=persona.disc_type,
                        sort_order=scenario.sort_order,
                        created_at=scenario.created_at,
                    )
                )

        return responses

    async def generate_scenarios(self, org_id: UUID) -> PlaygroundScenariosListResponse:
        """Generate 6 scenario cards for an organization."""
        # Deactivate existing scenarios
        with get_db_session() as db:
            db.query(PlaygroundScenario).filter(
                PlaygroundScenario.organization_id == org_id,
                PlaygroundScenario.is_active == True,
            ).update({"is_active": False})

        # Build context (optional enrichment from Company DNA)
        company_context = self._get_company_context(org_id)

        # Generate personas via AI
        personas_data = await self._generate_scenario_personas(company_context)

        # Create Persona + PlaygroundScenario records
        created = []
        with get_db_session() as db:
            for i, p in enumerate(personas_data):
                persona = Persona(
                    name=p["name"],
                    industry=p.get("industry", "General"),
                    disc_type=p.get("disc_type", "D"),
                    gender=p.get("gender"),
                    tone=p.get("tone"),
                    objection_patterns=p.get("objection_patterns", []),
                    background=p.get("background"),
                    system_prompt=p["system_prompt"],
                )
                db.add(persona)
                db.flush()

                scenario = PlaygroundScenario(
                    organization_id=org_id,
                    persona_id=persona.id,
                    title=p["title"],
                    description=p.get("description", ""),
                    difficulty=p.get("difficulty", "medium"),
                    tags=p.get("tags", []),
                    sort_order=i,
                )
                db.add(scenario)
                db.flush()

                created.append(
                    PlaygroundScenarioResponse(
                        id=str(scenario.id),
                        title=scenario.title,
                        description=scenario.description,
                        difficulty=scenario.difficulty,
                        tags=scenario.tags or [],
                        persona_name=persona.name,
                        persona_disc_type=persona.disc_type,
                        sort_order=scenario.sort_order,
                        created_at=scenario.created_at,
                    )
                )

        return PlaygroundScenariosListResponse(
            scenarios=created,
            has_company_dna=self._has_company_dna(org_id),
        )

    async def start_session(
        self,
        user_id: UUID,
        org_id: UUID,
        scenario_id: Optional[str] = None,
        custom_prompt: Optional[str] = None,
    ) -> PlaygroundStartResponse:
        """Start a playground training session."""
        if not scenario_id and not custom_prompt:
            raise ValueError("Either scenario_id or custom_prompt is required")

        if scenario_id:
            return await self._start_from_scenario(user_id, org_id, scenario_id)
        else:
            return await self._start_from_custom(user_id, org_id, custom_prompt)

    async def _start_from_scenario(
        self, user_id: UUID, org_id: UUID, scenario_id: str
    ) -> PlaygroundStartResponse:
        """Start session from a pre-generated scenario card."""
        with get_db_session() as db:
            scenario = (
                db.query(PlaygroundScenario).filter(PlaygroundScenario.id == scenario_id).first()
            )
            if not scenario:
                raise ValueError("Scenario not found")

            persona = db.query(Persona).filter(Persona.id == scenario.persona_id).first()
            if not persona:
                raise ValueError("Persona not found for scenario")

            session = TrainingSession(
                user_id=user_id,
                persona_id=persona.id,
                session_type="voice",
                status="in_progress",
                started_at=datetime.utcnow(),
                created_at=datetime.utcnow(),
                session_metadata={
                    "mode": "playground",
                    "scenario_id": str(scenario.id),
                    "scenario_title": scenario.title,
                    "difficulty": scenario.difficulty,
                },
            )
            db.add(session)
            db.flush()

            return PlaygroundStartResponse(
                session_id=str(session.id),
                persona_name=persona.name,
            )

    async def _start_from_custom(
        self, user_id: UUID, org_id: UUID, custom_prompt: str
    ) -> PlaygroundStartResponse:
        """Start session from a custom user prompt."""
        company_context = self._get_company_context(org_id)
        persona_data = await self._generate_custom_persona(company_context, custom_prompt)

        with get_db_session() as db:
            persona = Persona(
                name=persona_data["name"],
                industry=persona_data.get("industry", "General"),
                disc_type=persona_data.get("disc_type", "D"),
                gender=persona_data.get("gender"),
                tone=persona_data.get("tone"),
                objection_patterns=persona_data.get("objection_patterns", []),
                background=persona_data.get("background"),
                system_prompt=persona_data["system_prompt"],
            )
            db.add(persona)
            db.flush()

            session = TrainingSession(
                user_id=user_id,
                persona_id=persona.id,
                session_type="voice",
                status="in_progress",
                started_at=datetime.utcnow(),
                created_at=datetime.utcnow(),
                session_metadata={
                    "mode": "playground",
                    "custom_prompt": custom_prompt[:200],
                    "scenario_title": f"Custom: {persona.name}",
                    "difficulty": "custom",
                },
            )
            db.add(session)
            db.flush()

            return PlaygroundStartResponse(
                session_id=str(session.id),
                persona_name=persona.name,
            )

    # --- Private helpers ---

    def _scenario_to_response(self, scenario: PlaygroundScenario) -> PlaygroundScenarioResponse:
        """Convert a PlaygroundScenario ORM model to response DTO."""
        return PlaygroundScenarioResponse(
            id=str(scenario.id),
            title=scenario.title,
            description=scenario.description,
            difficulty=scenario.difficulty,
            tags=scenario.tags or [],
            persona_name=scenario.persona.name if scenario.persona else "Unknown",
            persona_disc_type=scenario.persona.disc_type if scenario.persona else None,
            sort_order=scenario.sort_order,
            created_at=scenario.created_at,
        )

    def _has_company_dna(self, org_id: UUID) -> bool:
        """Check if organization has Company DNA configured."""
        from app.models.company_dna import CompanyDna

        with get_db_session() as db:
            return (
                db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
                is not None
            )

    def _get_company_context(self, org_id: UUID) -> str:
        """Get company context if available, otherwise return generic context."""
        try:
            from app.features.hatch_courses.context_builder import build_company_context

            context = build_company_context(org_id)
            if context and context != "No company context available.":
                return context
        except Exception as e:
            logger.warning(f"Could not load company context: {e}")

        return (
            "Residential real estate practice. The user is a licensed residential real estate agent "
            "(buyer's agent, listing agent, or both — full-service). "
            "Every AI persona is a CLIENT: buyers, sellers, investors, renters becoming buyers, "
            "or referral leads — never the agent. Scenarios: showings, listings, offers, inspections, "
            "pricing, objections, negotiations, referrals."
        )

    async def _generate_scenario_personas(self, company_context: str) -> List[dict]:
        """Generate 6 diverse client personas via OpenAI (buyers, sellers, leads)."""
        system_prompt = """You are an expert at creating realistic CLIENT personas for residential real estate voice practice.

The human user is always a RESIDENTIAL REAL ESTATE AGENT (may represent buyers, sellers, or both). Every generated persona must be a CLIENT — never the agent.

Generate exactly 6 diverse personas.

Include a MIX of client types:
- At least 2 homebuyers (or investor buyers)
- At least 2 home sellers (listing / listing interview / pricing conversation)
- Remaining 2: early-stage buyer leads, renters looking to buy, referral, or past client — still residential, still client

Requirements:
- Vary DISC types: include at least one of each (D, I, S, C) across the six, plus 2 more
- Vary difficulty: 2 easy, 2 medium, 2 hard
- Titles must sound like real situations (e.g. "The Pre-Listing Perfectionist", "The Multiple-Offer Panic Buyer")
- Objections: financing, inspection, price, commission, timeline, staging, showings, etc. as appropriate to buyer vs seller
- IMPORTANT: 1 of 6 is "poor fit" — client who is a bad match for this agent (e.g. wants commercial only, outside farm area, unrealistic expectations).
- 1 of 6 is "partial fit" — could work but has gaps (timing, budget, spouse, etc.)

Return JSON with key "personas" containing an array of 6 objects, each with:
- title: catchy scenario title (string)
- name: realistic full name (string)
- gender: "male", "female", or "non-binary" (string) — for voice realism
- description: 1-2 sentence scenario setup (string)
- difficulty: "easy", "medium", or "hard" (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: "Residential real estate" or short label (string)
- tone: communication style (string)
- background: 2-3 sentences (string)
- objection_patterns: array of 3-5 short objection strings
- tags: array of 2-3 tags — include one of: buyer, seller, lead, investor (as applicable)
- fit_level: "good", "partial", or "poor" (string) — most should be "good"
- fit_gaps: array of strings (only for "partial" fit)
- disqualifying_reasons: array of strings (only for "poor" fit)
- system_prompt: 200-400 words; persona is CLIENT (buyer or seller); user is their residential agent; NEVER instruct the AI to play the realtor"""

        user_prompt = f"""Company/Training Context:
{company_context}

Generate 6 mixed residential real estate CLIENT personas (buyers + sellers + at least one lead-style). Include 1 poor fit and 1 partial fit. User is always the agent."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                        "temperature": 0.8,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = json.loads(data["choices"][0]["message"]["content"])
                personas = content.get("personas", [])

                if len(personas) < 6:
                    logger.warning(f"AI returned {len(personas)} personas instead of 6")

                return personas[:6]

        except Exception as e:
            logger.error(f"Scenario generation failed: {e}")
            return self._fallback_personas()

    async def _generate_custom_persona(self, company_context: str, custom_prompt: str) -> dict:
        """Generate a single persona from a custom user prompt."""
        system_prompt = """You are an expert at residential real estate roleplay for voice practice.

The human user is a RESIDENTIAL REAL ESTATE AGENT (buyer's side, listing side, or general — as fits the request).

Generate exactly one CLIENT persona: homebuyer, home seller, investor buyer, early-stage lead, or renter becoming a buyer — never the agent.

Return JSON with these keys:
- name: realistic full name (string)
- gender: "male", "female", or "non-binary" (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: "Residential real estate" or a short label (string)
- tone: communication style (string)
- background: 2-3 sentences (string)
- objection_patterns: array of 3-5 objections appropriate to buyer or seller (string)
- system_prompt: 200-400 words; persona is the CLIENT; user is their residential agent; never play the agent"""

        user_prompt = f"""Company Context:
{company_context}

User's scenario request:
{custom_prompt}

Generate one residential CLIENT persona matching the request. User practices as the real estate agent."""

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                return json.loads(data["choices"][0]["message"]["content"])

        except Exception as e:
            logger.error(f"Custom persona generation failed: {e}")
            return {
                "name": "Jordan Ellis",
                "gender": "male",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Direct, time-pressed",
                "background": "Pre-approved buyer looking for a single-family home under a tight lease-end deadline. Working with you as their realtor.",
                "objection_patterns": [
                    "How fast can we actually close?",
                    "I'm not overpaying in this market",
                    "What if the inspection turns up foundation issues?",
                ],
                "system_prompt": f"You are Jordan Ellis, a residential BUYER. The user is your real estate agent. Scenario: '{custom_prompt}'. Be direct; ask about offers, timelines, risks. You are the client, not the agent.",
            }

    def _fallback_personas(self) -> List[dict]:
        """Return fallback personas if AI generation fails (mixed buyers & sellers)."""
        return [
            {
                "title": "The Rate-Worried First-Timer",
                "name": "Patricia Wells",
                "gender": "female",
                "description": "Pre-approved but frozen by headlines; needs her agent to translate rates into a real payment plan.",
                "difficulty": "hard",
                "disc_type": "C",
                "industry": "Residential real estate",
                "tone": "Analytical, anxious",
                "background": "First-time buyer; the user is your residential buyer's agent.",
                "objection_patterns": [
                    "Run the numbers again with taxes and insurance",
                    "What if rates drop right after we lock?",
                    "This comp sold for less — justify the ask",
                ],
                "tags": ["buyer", "first-time", "financing"],
                "system_prompt": "You are Patricia Wells, a first-time HOMEBUYER. The user is YOUR residential real estate agent. You are the client. Ask about costs, comps, and risk.",
            },
            {
                "title": "The Commission Question Seller",
                "name": "Robert Hale",
                "gender": "male",
                "description": "Interviewing listing agents — pushes on fee, marketing, and timeline.",
                "difficulty": "medium",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Direct, skeptical",
                "background": "Homeowner comparing agents before listing a single-family home. The user is one of the agents.",
                "objection_patterns": [
                    "Why shouldn't I use a discount broker?",
                    "What do I get for a full commission?",
                    "Prove you'll get foot traffic",
                    "I want out of the contract if you're not performing",
                ],
                "tags": ["seller", "listing", "interview"],
                "system_prompt": "You are Robert Hale, a HOMEOWNER selling. The user is YOUR listing agent (residential realtor). You are the client — challenge value and fees. Never play the agent.",
            },
            {
                "title": "The All-Cash Investor Buyer",
                "name": "Sarah Chen",
                "gender": "female",
                "description": "Wants a duplex; expects speed and clean numbers from her buyer's agent.",
                "difficulty": "hard",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Direct, impatient",
                "background": "Residential investor; the user is your agent.",
                "objection_patterns": [
                    "Bottom line — will this cash flow?",
                    "Why that offer price — defend it",
                    "I need a backup property lined up",
                ],
                "tags": ["buyer", "investor", "cash"],
                "system_prompt": "You are Sarah Chen, a BUYER of investment property. The user is YOUR residential agent. Brief and demanding.",
            },
            {
                "title": "The Staging-Shy Seller",
                "name": "Maria Santos",
                "gender": "female",
                "description": "Ready to list but resistant to staging — you're her listing agent advising what sells.",
                "difficulty": "easy",
                "disc_type": "S",
                "industry": "Residential real estate",
                "tone": "Polite, hesitant",
                "background": "Seller who thinks the house should 'sell itself.' Nervous about cost and strangers in the home.",
                "objection_patterns": [
                    "We kept this place spotless — why stage?",
                    "Can't buyers use imagination?",
                    "I'd rather drop the price than pay for staging",
                    "Do people really care about paint color?",
                ],
                "tags": ["seller", "listing", "staging"],
                "system_prompt": "You are Maria Santos, a HOMEOWNER listing with the user as YOUR listing agent. You are the seller client. Push back on staging; need empathy and proof.",
            },
            {
                "title": "The Offer-Strategy Buyer",
                "name": "Lisa Rodriguez",
                "gender": "female",
                "description": "In a multiple-offer situation — you're her buyer's agent calming and strategizing.",
                "difficulty": "medium",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Assertive, stressed",
                "background": "Buyer who lost two houses already; urgent but picky.",
                "objection_patterns": [
                    "I'm not waiving inspection",
                    "Escalation clause feels desperate",
                    "They'll take less — tell them we're walking",
                ],
                "tags": ["buyer", "negotiation", "offer"],
                "system_prompt": "You are Lisa Rodriguez, a residential BUYER. The user is YOUR agent. Challenge strategy; stay realistic.",
            },
            {
                "title": "The Past-Client Referral Lead",
                "name": "Tom Bailey",
                "gender": "male",
                "description": "Friend of a past client — early stage, vague on budget; you're nurturing the relationship.",
                "difficulty": "easy",
                "disc_type": "I",
                "industry": "Residential real estate",
                "tone": "Friendly, non-committal",
                "background": "May buy in 6–12 months; was referred to you. Residential search only.",
                "objection_patterns": [
                    "We're just starting to look",
                    "Send me stuff online first",
                    "I'm not signing anything yet",
                    "Can't we just drive around Sunday?",
                ],
                "tags": ["lead", "buyer", "referral"],
                "system_prompt": "You are Tom Bailey, a prospective BUYER referred to the user. The user is YOUR residential agent. Early funnel — need education without pressure. You are not the agent.",
            },
        ]
