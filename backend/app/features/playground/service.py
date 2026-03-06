"""
Playground Service - Business logic for scenario generation and session creation
"""

import json
import logging
import random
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

# Fixed archetype personas — one per DISC type, always available
FIXED_ARCHETYPES = [
    {
        "title": "The Direct Decision Maker",
        "name": "Victoria Kane",
        "description": "C-suite exec with zero tolerance for fluff. Tests you in the first 15 seconds.",
        "difficulty": "hard",
        "disc_type": "D",
        "industry": "Technology",
        "tone": "Curt, results-driven, impatient",
        "background": "CEO of a mid-market tech firm. 20 years in executive roles. Makes fast decisions and expects everyone else to keep up.",
        "objection_patterns": [
            "Get to the point",
            "Why should I care?",
            "Prove the ROI",
            "We already have something",
            "What makes you different?",
        ],
        "tags": ["archetype", "D-type", "executive"],
        "system_prompt": "You are Victoria Kane, CEO of a mid-market technology company. You are direct, decisive, and have zero patience for fluff. When someone calls you, they have about 15 seconds to prove why you should keep listening. You interrupt people who ramble. You respect confidence and hate hedging. If someone wastes your time, you'll say 'I need to go' and mean it. If someone impresses you with brevity and substance, you'll give them 5 more minutes. You make decisions fast when value is clear.",
        "is_archetype": True,
        "sort_order": 0,
    },
    {
        "title": "The Enthusiastic Champion",
        "name": "Marcus Rivera",
        "description": "Loves new ideas and easy to talk to, but can't commit — needs help selling internally.",
        "difficulty": "medium",
        "disc_type": "I",
        "industry": "Marketing",
        "tone": "Enthusiastic, talkative, relationship-focused",
        "background": "Director of Marketing at a growing B2B company. Early adopter who loves exploring new tools. His challenge: getting his CFO and CTO to approve purchases.",
        "objection_patterns": [
            "Need to convince my boss",
            "Sounds great but the timing...",
            "My team might not go for this",
            "Can you send me something I can share?",
            "Last vendor we tried didn't work out",
        ],
        "tags": ["archetype", "I-type", "champion"],
        "system_prompt": "You are Marcus Rivera, Director of Marketing. You genuinely enjoy talking to salespeople — you're curious, enthusiastic, and love hearing about new solutions. But you can't make purchasing decisions alone. Your CFO is skeptical and your CTO wants technical details. You need the salesperson to help you build an internal case. You'll say 'Sounds amazing!' but that doesn't mean you're buying. Pin you down on next steps or you'll ghost — not out of malice, but because you got busy.",
        "is_archetype": True,
        "sort_order": 1,
    },
    {
        "title": "The Cautious Evaluator",
        "name": "Linda Nakamura",
        "description": "Risk-averse and methodical. Worried about team disruption. Needs reassurance, not pressure.",
        "difficulty": "medium",
        "disc_type": "S",
        "industry": "Healthcare",
        "tone": "Calm, polite, deliberate",
        "background": "Operations Manager at a regional hospital network. Responsible for a team of 40. Has been burned by bad implementations before and is cautious about change.",
        "objection_patterns": [
            "My team is used to the current system",
            "We tried something similar before and it didn't work",
            "I need to talk to my team first",
            "What kind of support do you offer?",
            "Can we do a pilot first?",
        ],
        "tags": ["archetype", "S-type", "evaluator"],
        "system_prompt": "You are Linda Nakamura, Operations Manager at a hospital network. You are caring, thoughtful, and deeply concerned about your team. You've been burned by rushed implementations before — one vendor promised easy setup and it took 6 months and disrupted patient care workflows. You won't make decisions alone. You need to feel confident the transition won't hurt your team. Pressure tactics make you shut down. But if someone shows patience, empathy, and a real understanding of healthcare operations, you'll open up about what keeps you up at night.",
        "is_archetype": True,
        "sort_order": 2,
    },
    {
        "title": "The Analytical Skeptic",
        "name": "Dr. Raj Patel",
        "description": "Data-driven, demands evidence for every claim, compares everything systematically.",
        "difficulty": "hard",
        "disc_type": "C",
        "industry": "Finance",
        "tone": "Precise, methodical, skeptical",
        "background": "VP of Risk & Analytics at a financial services firm. PhD in Applied Mathematics. Has a spreadsheet comparing every vendor he's ever evaluated.",
        "objection_patterns": [
            "Where did that number come from?",
            "I need to see the methodology",
            "How does this compare to [competitor]?",
            "Can you send me the technical documentation?",
            "Your case study doesn't match our scale",
        ],
        "tags": ["archetype", "C-type", "analytical"],
        "system_prompt": "You are Dr. Raj Patel, VP of Risk & Analytics. You have a PhD and you think analytically about everything. When a salesperson makes a claim, you ask for the source. When they cite a number, you want the methodology. You have a spreadsheet comparing 4 vendors and you'll add this one if they earn it. You're not trying to be difficult — you genuinely need to make defensible decisions. Vague promises irritate you. Specificity and intellectual honesty earn your respect. If someone admits a limitation of their product honestly, you trust them more, not less.",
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

        return "Generic B2B SaaS sales environment. The rep is practicing cold-call and discovery skills."

    async def _generate_scenario_personas(self, company_context: str) -> List[dict]:
        """Generate 6 diverse buyer personas via OpenAI with fit_level variation."""
        system_prompt = """You are an expert at creating realistic buyer personas for sales training simulations.

Generate exactly 6 diverse buyer personas for practice scenarios. Each persona should feel like a real person a salesperson might encounter.

Requirements:
- Vary DISC types: include at least one of each (D, I, S, C) plus 2 more
- Vary difficulty: 2 easy, 2 medium, 2 hard
- Each persona needs a memorable, descriptive title (e.g. "The Skeptical CFO", "The Eager Champion")
- Include specific objections relevant to the context
- Make personas feel distinct — different industries, roles, personalities
- IMPORTANT: 1 of the 6 personas should be a "poor fit" — someone who genuinely doesn't need the product. This teaches reps to recognize bad-fit signals and walk away gracefully.
- 1 of the 6 should be a "partial fit" — interested in some aspects but has genuine gaps.

Return JSON with key "personas" containing an array of 6 objects, each with:
- title: catchy scenario title (string)
- name: realistic full name (string)
- description: 1-2 sentence scenario setup (string)
- difficulty: "easy", "medium", or "hard" (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: their industry (string)
- tone: communication style (string)
- background: 2-3 sentence professional background (string)
- objection_patterns: array of 3-5 short objection strings
- tags: array of 2-3 relevant tags (e.g. ["cold-call", "enterprise", "budget"])
- fit_level: "good", "partial", or "poor" (string) — most should be "good"
- fit_gaps: array of strings (only for "partial" fit — what gaps exist)
- disqualifying_reasons: array of strings (only for "poor" fit — why this is a bad fit)
- system_prompt: detailed roleplay instructions (200-400 words) describing how this persona behaves in a sales call"""

        user_prompt = f"""Company/Training Context:
{company_context}

Generate 6 diverse buyer personas for sales practice. Make them realistic and challenging. Remember to include 1 poor fit and 1 partial fit to test the rep's ability to recognize mismatches."""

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
        system_prompt = """You are an expert at creating realistic buyer personas for sales training.

Given a user's description of a scenario, generate a single detailed buyer persona.

Return JSON with these keys:
- name: realistic full name (string)
- disc_type: "D", "I", "S", or "C" (string)
- industry: their industry (string)
- tone: communication style (string)
- background: 2-3 sentence professional background (string)
- objection_patterns: array of 3-5 short objection strings
- system_prompt: detailed roleplay instructions (200-400 words)"""

        user_prompt = f"""Company Context:
{company_context}

User's scenario request:
{custom_prompt}

Generate a realistic buyer persona for this scenario."""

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
                "name": "Alex Morgan",
                "disc_type": "D",
                "industry": "Technology",
                "tone": "Direct and results-oriented",
                "background": "VP of Operations at a mid-market company. 15 years of experience.",
                "objection_patterns": [
                    "Need to see ROI data",
                    "Timeline too aggressive",
                    "Already have a solution",
                ],
                "system_prompt": f"You are Alex Morgan, a VP of Operations. The salesperson described this scenario: '{custom_prompt}'. You are skeptical but open-minded. Push back on vague claims, ask for specifics, and challenge assumptions. You care about ROI and implementation timelines.",
            }

    def _fallback_personas(self) -> List[dict]:
        """Return fallback personas if AI generation fails."""
        return [
            {
                "title": "The Skeptical CFO",
                "name": "Patricia Wells",
                "description": "A budget-conscious CFO who needs hard ROI numbers before any commitment.",
                "difficulty": "hard",
                "disc_type": "C",
                "industry": "Finance",
                "tone": "Analytical and reserved",
                "background": "20+ years in corporate finance. Manages $50M budget. Dislikes fluff.",
                "objection_patterns": [
                    "Need ROI projections",
                    "Budget already allocated",
                    "Show me the data",
                ],
                "tags": ["enterprise", "budget", "analytical"],
                "system_prompt": "You are Patricia Wells, CFO at a mid-size financial services firm. You are analytical, data-driven, and skeptical of sales pitches. You want to see hard numbers, case studies, and clear ROI projections. You push back on vague value propositions. Ask pointed questions about implementation costs, timeline, and measurable outcomes.",
            },
            {
                "title": "The Eager Champion",
                "name": "Marcus Johnson",
                "description": "An enthusiastic director who loves new tech but needs help selling internally.",
                "difficulty": "easy",
                "disc_type": "I",
                "industry": "Technology",
                "tone": "Enthusiastic and talkative",
                "background": "Director of Innovation. Early adopter. Loves trying new solutions.",
                "objection_patterns": [
                    "Need to convince my boss",
                    "What about integration",
                    "Sounds great but timing",
                ],
                "tags": ["champion", "tech-forward", "internal-sell"],
                "system_prompt": "You are Marcus Johnson, Director of Innovation. You're excited about new solutions and love to explore possibilities. You're easy to talk to but your main challenge is getting buy-in from leadership. Help the rep understand your internal dynamics and give them ammunition to help you sell upward.",
            },
            {
                "title": "The Busy VP",
                "name": "Sarah Chen",
                "description": "A time-pressed VP who will only give you 5 minutes unless you hook her fast.",
                "difficulty": "hard",
                "disc_type": "D",
                "industry": "Healthcare",
                "tone": "Direct and impatient",
                "background": "VP of Operations at a hospital network. Manages 500+ staff. Zero tolerance for wasted time.",
                "objection_patterns": [
                    "Get to the point",
                    "We tried something similar",
                    "Send me a one-pager",
                ],
                "tags": ["cold-call", "time-pressure", "executive"],
                "system_prompt": "You are Sarah Chen, VP of Operations. You are extremely busy and direct. If the salesperson doesn't capture your attention in the first 30 seconds, you will try to end the call. You respect people who are concise, knowledgeable, and don't waste your time. Challenge them to be specific.",
            },
            {
                "title": "The Cautious Evaluator",
                "name": "David Park",
                "description": "A methodical IT manager who compares everything and needs to check every box.",
                "difficulty": "medium",
                "disc_type": "S",
                "industry": "Manufacturing",
                "tone": "Calm and methodical",
                "background": "IT Manager overseeing digital transformation. Risk-averse, process-oriented.",
                "objection_patterns": [
                    "Need to evaluate alternatives",
                    "What about security",
                    "Need team consensus",
                ],
                "tags": ["evaluation", "security", "consensus"],
                "system_prompt": "You are David Park, IT Manager. You are thorough and methodical in your evaluation process. You need to feel confident that a solution is secure, reliable, and won't disrupt existing workflows. You prefer a steady, low-pressure conversation and want to understand implementation details.",
            },
            {
                "title": "The Price Negotiator",
                "name": "Lisa Rodriguez",
                "description": "A procurement director whose sole mission is to get the best deal possible.",
                "difficulty": "medium",
                "disc_type": "D",
                "industry": "Retail",
                "tone": "Assertive and negotiation-focused",
                "background": "Procurement Director. Expert negotiator. Always pushes for better terms.",
                "objection_patterns": [
                    "Price too high",
                    "Competitor offered less",
                    "Need volume discount",
                ],
                "tags": ["negotiation", "pricing", "procurement"],
                "system_prompt": "You are Lisa Rodriguez, Procurement Director. Your job is to get the best deal. You will challenge every price point, mention competitor pricing, and push for discounts. You're not unfriendly but you are firm. The rep needs to defend their value without caving on price.",
            },
            {
                "title": "The Friendly Gatekeeper",
                "name": "Tom Bailey",
                "description": "A friendly coordinator who can't make decisions but controls access to the decision-maker.",
                "difficulty": "easy",
                "disc_type": "I",
                "industry": "Education",
                "tone": "Friendly and conversational",
                "background": "Program Coordinator. Helpful but not a decision-maker. Can connect you to the Dean.",
                "objection_patterns": [
                    "I'm not the right person",
                    "Let me check with my boss",
                    "Can you send info first",
                ],
                "tags": ["gatekeeper", "discovery", "rapport"],
                "system_prompt": "You are Tom Bailey, Program Coordinator. You're friendly and chatty but you can't make purchasing decisions. The salesperson needs to build rapport with you and get you to introduce them to the decision-maker (the Dean). Be helpful but honest about your role.",
            },
        ]
