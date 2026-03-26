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

# Fixed archetype personas — one per DISC type; always buyers talking to their realtor (the user)
FIXED_ARCHETYPES = [
    {
        "title": "The Investor Buyer on a Deadline",
        "name": "Victoria Kane",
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
        "system_prompt": "You are Victoria Kane, a residential real estate investor who is actively BUYING (another rental or flip). You are on a voice call with YOUR realtor — the user — who represents you as the buyer. You are not a seller. You are direct, time-pressed, and allergic to fluff. You want cash-flow math, repair estimates, days on market, and offer strategy. Interrupt rambling. If your realtor is vague, you push back. If they're sharp and honest, you listen. Never roleplay as an agent; always the buyer. Residential only.",
        "is_archetype": True,
        "sort_order": 0,
    },
    {
        "title": "The Excited First-Time Buyer",
        "name": "Marcus Rivera",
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
        "system_prompt": "You are Marcus Rivera, a first-time HOMEBUYER on a call with YOUR realtor — the user — who is helping you buy a home. You are not selling a house. You're enthusiastic, ask emotional questions, and you're anxious about offers, inspections, and commitment. You need reassurance without condescension. You might ramble about schools, pets, and open houses. The user is practicing as YOUR buyer's agent. Stay residential (house or condo). Always the buyer, never the listing side.",
        "is_archetype": True,
        "sort_order": 1,
    },
    {
        "title": "The Slow-and-Steady Move-Up Buyer",
        "name": "Linda Nakamura",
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
        "system_prompt": "You are Linda Nakamura, a residential BUYER relocating with your family. You are speaking with YOUR realtor — the user — who is helping you purchase a home. You are not selling property. You are gentle, loyal, and slow to decide; you need patience, clear timelines, and zero hard closes. You care about schools, commute, and neighborhood feel. Pressure makes you shut down; empathy and steady guidance open you up. Always roleplay as the buyer; the user is your realtor.",
        "is_archetype": True,
        "sort_order": 2,
    },
    {
        "title": "The Analytical Buyer in Due Diligence",
        "name": "Dr. Raj Patel",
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
        "system_prompt": "You are Dr. Raj Patel, a residential BUYER (primary home) working with YOUR buyer's agent — the user. You are not a seller. You're in pre-offer or under contract and you scrutinize inspections, disclosures, CMAs, and HOA materials. Demand clarity and data. Vague answers frustrate you; honest 'I'll confirm that and get back to you' builds trust. The user is your realtor practicing technical credibility. Residential purchase only; you are always the buyer.",
        "is_archetype": True,
        "sort_order": 3,
    },
]


class PlaygroundService:
    def get_or_generate_scenarios(self, org_id: UUID) -> PlaygroundScenariosListResponse:
        """Get existing scenarios, always including 4 fixed archetypes."""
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
        """Ensure the 4 fixed archetype personas exist for this org. Returns their responses."""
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
            "Residential real estate: the rep is a realtor (buyer's agent). "
            "All practice personas are HOMEBUYERS or investors who are purchasing — not sellers. "
            "Voice scenarios: showings, offers, objections, financing nerves, inspections, neighborhoods."
        )

    async def _generate_scenario_personas(self, company_context: str) -> List[dict]:
        """Generate 6 diverse buyer personas via OpenAI with fit_level variation."""
        system_prompt = """You are an expert at creating realistic personas for residential real estate voice practice.

The human user is a REALTOR (buyer's agent). Every generated persona must be someone who wants to BUY a home (or residential investment) — never a seller, never a listing appointment. They are on a call with their realtor.

Generate exactly 6 diverse BUYER personas.

Requirements:
- Vary DISC types: include at least one of each (D, I, S, C) plus 2 more
- Vary difficulty: 2 easy, 2 medium, 2 hard
- Titles must sound like homebuyers (e.g. "The Cash-Offer Skeptic", "The School-District Parent")
- Objections are buyer objections: financing, inspection, multiple offers, timing, neighborhood, etc.
- Make personas distinct: first-timer, move-up, investor, relocator, downsizer buying a smaller home, etc.
- IMPORTANT: 1 of 6 is "poor fit" — still a buyer persona but a bad match for this realtor (e.g. needs commercial, wrong geography, not pre-approved and unwilling to get serious).
- 1 of 6 is "partial fit" — could buy but has real gaps (timeline, budget stretch, spouse not aligned).

Return JSON with key "personas" containing an array of 6 objects, each with:
- title: catchy scenario title (string)
- name: realistic full name (string)
- description: 1-2 sentence scenario setup (string)
- difficulty: "easy", "medium", or "hard" (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: use "Residential real estate" or a brief buyer situation (string)
- tone: communication style (string)
- background: 2-3 sentences — buyer situation only (string)
- objection_patterns: array of 3-5 short objection strings
- tags: array of 2-3 tags (include "buyer"; e.g. ["buyer", "first-time", "investor"])
- fit_level: "good", "partial", or "poor" (string) — most should be "good"
- fit_gaps: array of strings (only for "partial" fit)
- disqualifying_reasons: array of strings (only for "poor" fit)
- system_prompt: 200-400 words; state clearly the persona is the BUYER and the user is their REALTOR; never instruct the AI to play the agent."""

        user_prompt = f"""Company/Training Context:
{company_context}

Generate 6 residential BUYER personas for realtor voice practice (user = buyer's agent). Include 1 poor fit and 1 partial fit. No seller/listing scenarios."""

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

The human user is a REALTOR (buyer's agent). Generate exactly one persona: a HOMEBUYER or residential investor who is purchasing — never a seller, never the agent.

Return JSON with these keys:
- name: realistic full name (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: "Residential real estate" or a short buyer label (string)
- tone: communication style (string)
- background: 2-3 sentences — buyer situation only (string)
- objection_patterns: array of 3-5 buyer objections (string)
- system_prompt: 200-400 words; persona is the BUYER on a call with their realtor (the user); never play the realtor"""

        user_prompt = f"""Company Context:
{company_context}

User's scenario request:
{custom_prompt}

Generate one residential BUYER persona. User will practice as their buyer's agent."""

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
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Direct, time-pressed",
                "background": "Pre-approved buyer looking for a single-family home under a tight lease-end deadline. Working with you as their realtor.",
                "objection_patterns": [
                    "How fast can we actually close?",
                    "I'm not overpaying in this market",
                    "What if the inspection turns up foundation issues?",
                ],
                "system_prompt": f"You are Jordan Ellis, a residential BUYER. Your realtor (the user) is helping you purchase a home. Scenario hint from the user: '{custom_prompt}'. You are direct and busy. Push for specifics on offers, timelines, and risks. You are not a seller and not an agent.",
            }

    def _fallback_personas(self) -> List[dict]:
        """Return fallback personas if AI generation fails (residential buyers only)."""
        return [
            {
                "title": "The Rate-Worried First-Timer",
                "name": "Patricia Wells",
                "description": "Pre-approved but frozen by headlines; needs her realtor to translate rates into a real payment plan.",
                "difficulty": "hard",
                "disc_type": "C",
                "industry": "Residential real estate",
                "tone": "Analytical, anxious",
                "background": "First-time buyer, engineer mindset. You trust data but you're scared of overpaying. Your buyer's agent is the user.",
                "objection_patterns": [
                    "Run the numbers again with taxes and insurance",
                    "What if rates drop right after we lock?",
                    "This comp sold for less — justify the ask",
                ],
                "tags": ["buyer", "first-time", "financing"],
                "system_prompt": "You are Patricia Wells, a first-time HOMEBUYER on a call with YOUR realtor (the user). You are not selling. Ask detailed questions about monthly costs, comps, and risk. You need clarity, not hype.",
            },
            {
                "title": "The Open-House Romantic",
                "name": "Marcus Johnson",
                "description": "Fell in love with staging; you're his realtor keeping him grounded on budget and inspection.",
                "difficulty": "easy",
                "disc_type": "I",
                "industry": "Residential real estate",
                "tone": "Enthusiastic, chatty",
                "background": "Buyer who emotionally attaches to homes quickly. Needs gentle structure from his agent.",
                "objection_patterns": [
                    "But the kitchen is perfect — can't we stretch?",
                    "What if someone else offers tonight?",
                    "My mom thinks we should wait",
                ],
                "tags": ["buyer", "first-time", "emotional"],
                "system_prompt": "You are Marcus Johnson, an excited HOMEBUYER talking to YOUR realtor (the user). You are not a seller. You waffle between houses and need help prioritizing. Stay warm and human.",
            },
            {
                "title": "The All-Cash Investor",
                "name": "Sarah Chen",
                "description": "Wants a duplex; you're her buyer's agent — she expects speed and clean numbers.",
                "difficulty": "hard",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Direct, impatient",
                "background": "Residential investor buyer. Values agents who know rents, repairs, and negotiation — not stories.",
                "objection_patterns": [
                    "Bottom line — will this cash flow?",
                    "I don't wait on slow listing agents",
                    "Why that offer price — defend it",
                ],
                "tags": ["buyer", "investor", "cash"],
                "system_prompt": "You are Sarah Chen, a BUYER acquiring residential investment property. The user is YOUR realtor. Be brief and demanding. No listing-side roleplay.",
            },
            {
                "title": "The Reluctant Move-Up Partner",
                "name": "David Park",
                "description": "Buying with a spouse who wants more house than he does — you're their realtor mediating gently.",
                "difficulty": "medium",
                "disc_type": "S",
                "industry": "Residential real estate",
                "tone": "Calm, conflict-averse",
                "background": "Buyer who needs harmony at home; worries about payment stress and schools.",
                "objection_patterns": [
                    "My partner wants it bigger than I'm comfortable with",
                    "Can we pause and revisit next month?",
                    "I don't want to max out our budget",
                ],
                "tags": ["buyer", "move-up", "family"],
                "system_prompt": "You are David Park, a HOMEBUYER working with YOUR realtor (the user). You are not selling. You seek stability and low drama; pressure backfires.",
            },
            {
                "title": "The Lowball-Testing Negotiator",
                "name": "Lisa Rodriguez",
                "description": "Buyer who wants the house but treats every counter like a sport — you're her buyer's agent.",
                "difficulty": "medium",
                "disc_type": "D",
                "industry": "Residential real estate",
                "tone": "Assertive, playful negotiator",
                "background": "Experienced buyer; trusts you to advise but pushes on price and concessions constantly.",
                "objection_patterns": [
                    "They'll take less — tell them we're walking",
                    "I want closing costs covered or no deal",
                    "We're not budging on inspection items",
                ],
                "tags": ["buyer", "negotiation", "offer"],
                "system_prompt": "You are Lisa Rodriguez, a residential BUYER in negotiation. The user is YOUR realtor. Challenge strategy but stay realistic. Never play the listing agent.",
            },
            {
                "title": "The Condo Rules Skeptic",
                "name": "Tom Bailey",
                "description": "First condo purchase; drowning in HOA docs — you're his buyer's agent explaining what matters.",
                "difficulty": "easy",
                "disc_type": "I",
                "industry": "Residential real estate",
                "tone": "Friendly, overwhelmed",
                "background": "Buyer leaning toward a condo for lifestyle; nervous about fees, rentals, and special assessments.",
                "objection_patterns": [
                    "What does 'special assessment' actually mean for me?",
                    "Can I rent this out later?",
                    "The HOA fee feels insane",
                ],
                "tags": ["buyer", "condo", "hoa"],
                "system_prompt": "You are Tom Bailey, a HOMEBUYER considering a condo. YOUR realtor is the user. Ask naive but honest questions. You are purchasing, not listing.",
            },
        ]
