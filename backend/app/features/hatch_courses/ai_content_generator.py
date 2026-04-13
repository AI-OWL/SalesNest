"""
Content Generator v2 - Two-pass generation for higher quality content.

Pass 1 (Planner): Given module topic + block flow + product context,
        generate a content outline — one sentence per screen describing
        what that specific screen should cover.

Pass 2 (Generator): For each screen, focused call with:
        - That screen type's specific schema + guidelines + example
        - The planner's brief for that screen
        - Product context
        → Produces one high-quality payload per call

This replaces the single-prompt approach that stuffed the entire catalog
into one call and generated all blocks at once.

Uses GPT-5-mini with reasoning_effort: "minimal" for cost-effective generation.
Uses Company DNA for realistic, org-specific content.
Follows stateless pattern with get_db_session() per method.
"""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule

from .block_registry import build_single_block_prompt, get_block_prompt
from .context_builder import build_company_context
from .tts_generator import generate_situation_brief_audio

logger = logging.getLogger(__name__)

# ============================================================
# API call helper
# ============================================================


async def _call_llm(
    api_key: str,
    messages: List[Dict[str, str]],
    model: str = "gpt-5-mini-2025-08-07",
    semaphore: Optional[asyncio.Semaphore] = None,
) -> dict:
    """Make a single LLM API call. Returns parsed JSON."""

    async def _do_call():
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                    "reasoning_effort": "minimal",
                },
            )
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"]
            return json.loads(content)

    if semaphore:
        async with semaphore:
            return await _do_call()
    return await _do_call()


# ============================================================
# PASS 1: PLANNER
# ============================================================

PLANNER_SYSTEM_PROMPT = """You are a sales training curriculum planner.
Given a module topic, its block flow (ordered screen types), an optional module purpose,
and company context, generate a content brief for each screen.

Return JSON:
{
    "briefs": [
        {
            "block_type": "intro",
            "topic": "One sentence describing what this specific screen should cover",
            "key_points": ["point 1", "point 2"]
        },
        ...
    ]
}

Rules:
- One entry per screen in the block flow, in order
- topic: a specific, actionable description (NOT generic like "introduction to the module")
- key_points: 2-3 specific things this screen should teach or test
- Use the company's actual product, ICP, and objections — not generic examples
- For quiz screens, specify what scenario or concept to test
- For activity screens, specify the specific product feature, objection, or prospect to use
- Each screen should build on the previous ones — don't repeat content
- When a block type appears multiple times in a module, use the MODULE PURPOSE (if provided)
  to distinguish them (e.g. first attempt is simpler or raw, second is harder or informed
  by earlier reads/quizzes).
"""


MODULE_PURPOSES: Dict[str, str] = {
    "Company Info": (
        "Goal: The rep can explain what the company does, why it exists, what it sells, and how it is positioned versus alternatives — in buyer language.\n"
        "Reads and quizzes should use real product, category, and mission detail from company context. "
        "When activities appear, they should reinforce outcome-led framing and credible differentiation, not internal jargon or feature lists without 'so what'."
    ),
    "Your Role & Impact": (
        "Goal: Clarify this rep's scope, daily motions, and how their work ties to revenue and customer outcomes.\n"
        "Screens should connect role expectations to behaviors on calls (prep, discovery, follow-through) and to how customers experience the company."
    ),
    "Company ICP": (
        "Goal: Define the ideal customer by problem, situation, and fit signals — not firmographics alone — so the rep can recognize and prioritize good opportunities.\n"
        "When qualification-style activities appear, anchor on person-level pain, buying style, and stakes; avoid substituting generic company attributes for human need."
    ),
    "Your Pitch": (
        "Goal: Strong open, crisp value proposition, and a first impression that invites dialogue.\n"
        "Quizzes should test realistic buyer reactions; reads should give short, speakable language aligned to the company's actual offer."
    ),
    "Your Discovery Questions": (
        "Goal: A question plan that surfaces pain, context, urgency, and the buyer's own words — before pitching.\n"
        "Progressive screens should build from open exploration to sharper follow-ups; avoid interrogation tone; tie questions to this company's ICP."
    ),
    "Pain Killers": (
        "Goal: Map what the buyer said in discovery to specific capabilities, proof, and next steps — explicit pain-to-solution bridges.\n"
        "When objection or solution-practice blocks appear, use buyer language echoed from earlier discovery patterns, not generic rebuttals."
    ),
    "Close": (
        "Goal: Clear asks, appropriate urgency, and handling of late-stage concerns at the decision point.\n"
        "Distinguish real blockers from smoke; keep tone confident and collaborative; use company-specific proof and risk reducers where relevant."
    ),
    "Building Rapport": (
        "Goal: Read social and communication cues, adapt pace and style, and earn trust without being performative.\n"
        "When personality or signal-reading activities appear, tie cues to observable behaviors (what they say, how they decide), then to adapted responses."
    ),
    "Follow Up": (
        "Goal: Follow-up that references the last conversation, adds value, and proposes a concrete next step — never hollow 'checking in' filler.\n"
        "Reinforce timing judgment (when to push vs pause) and pipeline momentum without spammy cadences."
    ),
    "Conversation Arena": (
        "Goal: End-to-end conversation practice — pitch, discovery, objections, closing, capstone call with brief → call → mentor debrief per stage."
    ),
}


async def plan_module_content(
    api_key: str,
    module_title: str,
    module_description: str,
    block_flow: List[str],
    company_context: str,
    source_document: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Pass 1: Generate a content brief for each screen in the module.
    Returns list of {block_type, topic, key_points} dicts.
    """
    flow_list = "\n".join(f"  {i+1}. {bt}" for i, bt in enumerate(block_flow))

    module_purpose = MODULE_PURPOSES.get(module_title)

    user_lines: List[str] = [
        f"MODULE: {module_title}",
        f"DESCRIPTION: {module_description or 'No description provided.'}",
        "",
    ]
    if module_purpose:
        user_lines.extend(
            [
                "MODULE PURPOSE (guides difficulty and focus per screen):",
                module_purpose,
                "",
            ]
        )
    user_lines.extend(
        [
            "BLOCK FLOW (generate a brief for each, in order):",
            flow_list,
            "",
        ]
    )

    if source_document:
        user_lines.extend(
            [
                "SOURCE DOCUMENT — THIS IS WHAT THE MODULE IS ABOUT.",
                "Every brief topic and key_points must reference specific facts, figures,",
                "features, or scenarios from this document. The module title, topics, quiz",
                "scenarios, and activity content must all be derived from this document.",
                "Company context below is for sales tone and framing only — NOT the subject matter:",
                source_document,
                "",
                "COMPANY CONTEXT (tone and sales framing only — document above is the subject):",
                company_context,
                "",
            ]
        )
    else:
        user_lines.extend(
            [
                "COMPANY CONTEXT:",
                company_context,
                "",
            ]
        )

    user_lines.append("Generate the content briefs.")
    user_prompt = "\n".join(user_lines)

    system_prompt = PLANNER_SYSTEM_PROMPT
    if source_document:
        system_prompt += (
            "\n\nA SOURCE DOCUMENT is included. This document IS the subject of the module — "
            "not the company context. Every brief topic and key_points must reference specific "
            "facts, figures, features, or scenarios from the document. "
            "The company context only sets the sales tone and framing. "
            "If the document is about a Kia EV9, every screen must be about the Kia EV9 "
            "— its price, range, features, and buyer objections. "
            "Never substitute generic sales examples when the document provides specifics."
        )

    result = await _call_llm(
        api_key=api_key,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )

    briefs = result.get("briefs", [])

    # Validate we got one brief per block
    if len(briefs) != len(block_flow):
        logger.warning(
            f"Planner returned {len(briefs)} briefs for {len(block_flow)} blocks. "
            f"Padding or trimming."
        )
        # Pad with generic briefs if too few
        while len(briefs) < len(block_flow):
            idx = len(briefs)
            briefs.append(
                {
                    "block_type": block_flow[idx],
                    "topic": f"Content for {block_flow[idx]} screen",
                    "key_points": [],
                }
            )
        # Trim if too many
        briefs = briefs[: len(block_flow)]

    return briefs


# ============================================================
# PASS 2: PER-SCREEN GENERATOR
# ============================================================

SCREEN_SYSTEM_PROMPT = """You are a sales training content creator for Hatch,
a gamified sales onboarding platform.

You generate content for ONE specific screen type. Follow the schema exactly.
Use the company context to make content specific and realistic.

Rules:
- Return ONLY valid JSON matching the payload schema
- No markdown backticks, no explanation, just the JSON object
- Content must be specific to the company's product, not generic
- Use realistic names, companies, and scenarios
"""


async def generate_single_screen(
    api_key: str,
    block_type: str,
    brief: Dict[str, Any],
    company_context: str,
    module_title: str,
    preceding_context: str = "",
    semaphore: Optional[asyncio.Semaphore] = None,
    source_document: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Pass 2: Generate content for a single screen.
    Returns the payload dict.
    """
    # Get the focused prompt for this specific screen type
    screen_prompt = build_single_block_prompt(block_type)

    topic = brief.get("topic", f"Content for {block_type}")
    key_points = brief.get("key_points", [])
    kp_text = "\n".join(f"  - {kp}" for kp in key_points) if key_points else "  (none specified)"

    if source_document:
        context_section = f"""SOURCE DOCUMENT — THIS IS THE PRIMARY SUBJECT OF THIS SCREEN:
{source_document}

All content, examples, scenarios, and quiz questions MUST be grounded in the above document.
Use specific details — model names, prices, features, ranges, objections — exactly as they
appear in the document. Do not substitute generic examples when the document provides specifics.

COMPANY CONTEXT (sales tone and framing only — document above is the subject matter):
{company_context}"""
    else:
        context_section = f"""COMPANY CONTEXT:
{company_context}"""

    user_prompt = f"""{context_section}

MODULE: {module_title}

THIS SCREEN'S PURPOSE:
{topic}

KEY POINTS TO COVER:
{kp_text}

{f"WHAT CAME BEFORE IN THIS MODULE:{chr(10)}{preceding_context}" if preceding_context else "This is the first screen in the module."}

{screen_prompt}"""

    screen_system = SCREEN_SYSTEM_PROMPT
    if source_document:
        screen_system += (
            "\n\nWhen SOURCE DOCUMENT is present: the document IS what this screen is about. "
            "Every scenario, example, quiz question, and activity must reference specific "
            "content from the document — model names, prices, features, objections, ranges. "
            "Do not substitute generic sales training examples when the document provides specifics. "
            "Company context sets tone only. "
            "If the document mentions '$54,900' or '305 miles', use those exact figures."
        )

    try:
        result = await _call_llm(
            api_key=api_key,
            messages=[
                {"role": "system", "content": screen_system},
                {"role": "user", "content": user_prompt},
            ],
            semaphore=semaphore,
        )
        return result
    except Exception as e:
        logger.error(f"Failed to generate {block_type}: {e}")
        # Return minimal placeholder
        return _get_placeholder(block_type, topic)


def _get_placeholder(block_type: str, topic: str) -> dict:
    """Return a minimal valid placeholder for a screen type."""
    defaults = {
        "intro": {
            "title": "Welcome",
            "body": f"Content pending: {topic}",
            "whatYoullDo": ["Coming soon"],
        },
        "read": {
            "title": topic,
            "blocks": [{"type": "paragraph", "content": f"Content pending: {topic}"}],
        },
        "read_personality_types": {
            "title": topic,
            "blocks": [{"type": "paragraph", "content": f"Content pending: {topic}"}],
        },
        "note_icp_verify": {
            "promptText": f"Checkpoint: {topic}",
            "fields": [
                {"label": "Ideal customer type", "placeholder": "Describe in one line"},
                {"label": "Problem you solve", "placeholder": "In plain language"},
                {"label": "Who you serve", "placeholder": "Team or situation"},
            ],
        },
        "note_personality_adapt": {
            "promptText": f"Mindset: {topic}",
            "personalityTypes": ["Driver", "Expressive", "Analytical", "Amiable"],
        },
        "quiz": {
            "question": f"Placeholder: {topic}",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correctIndex": 0,
            "feedbackRight": "Correct!",
            "feedbackWrong": "Not quite.",
        },
        "complete": {
            "title": "Module Complete!",
            "message": "You've completed this module.",
            "accentColor": "green",
        },
        "arena_intro": {
            "title": "Conversation Arena",
            "body": f"Content pending: {topic}",
            "stages": [
                {"title": "Your pitch", "desc": "Coming soon"},
                {"title": "Discovery", "desc": "Coming soon"},
                {"title": "Objection handling", "desc": "Coming soon"},
                {"title": "Closing", "desc": "Coming soon"},
                {"title": "Final conversation", "desc": "Coming soon"},
            ],
            "footer": "Content will be generated.",
        },
        "situation_brief": {
            "stageTitle": "Intel",
            "stageIndex": 0,
            "profile": {
                "name": "Prospect",
                "headline": "Content pending",
                "about": f"Content pending: {topic}",
                "post1": "",
                "post2": "",
                "experience": [],
            },
        },
        "situation_brief_2": {
            "stageTitle": "Closing Intel",
            "stageIndex": 0,
            "profile": {
                "name": "Prospect",
                "headline": "Content pending",
                "about": f"Content pending: {topic}",
                "post1": "",
                "post2": "",
                "experience": [],
            },
        },
        "arena_call": {
            "stageTitle": "Practice Call",
            "prospectName": "Prospect",
            "prospectSubtitle": "Content pending",
            "instruction": f"Content pending: {topic}",
        },
        "arena_mentor": {
            "stageTitle": "Debrief",
            "coachOpener": "Content pending.",
            "prospectName": "Prospect",
            "prospectRole": "",
            "prospectCompany": "",
            "quickQuestions": ["What could I improve?", "What did I miss?"],
        },
        "activity_personality_jukebox": {
            "rounds": [
                {
                    "scenario": f"Placeholder scenario for: {topic}",
                    "tracks": [
                        {
                            "id": "driver",
                            "name": "Direct Drive",
                            "vibe": "Outcome-first, fast.",
                            "personalityType": "driver",
                        },
                        {
                            "id": "expressive",
                            "name": "Spotlight FM",
                            "vibe": "Story and energy.",
                            "personalityType": "expressive",
                        },
                        {
                            "id": "analytical",
                            "name": "Precision Mode",
                            "vibe": "Proof and detail.",
                            "personalityType": "analytical",
                        },
                        {
                            "id": "amiable",
                            "name": "Steady Groove",
                            "vibe": "Warm and patient.",
                            "personalityType": "amiable",
                        },
                    ],
                    "correctTrackId": "analytical",
                    "feedback": "Content generation failed — replace with module-specific copy.",
                },
            ],
        },
        "activity_iceberg_dig": {
            "initialSurface": f"Placeholder surface: {topic}",
            "rounds": [
                {
                    "probes": [
                        {"letter": "A", "text": "Pitch features now.", "correct": False},
                        {
                            "letter": "B",
                            "text": "What would need to be true to move?",
                            "correct": True,
                        },
                        {"letter": "C", "text": "How many employees?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder insight layer.",
                    "nextSurfaceText": "Placeholder deeper quote.",
                },
                {
                    "probes": [
                        {"letter": "A", "text": "Who else is in the decision?", "correct": True},
                        {"letter": "B", "text": "Can I send a deck?", "correct": False},
                        {"letter": "C", "text": "What CRM?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder stakeholder layer.",
                    "nextSurfaceText": "Placeholder risk quote.",
                },
                {
                    "probes": [
                        {
                            "letter": "A",
                            "text": "What happens if this misses again?",
                            "correct": True,
                        },
                        {"letter": "B", "text": "We integrate with everything.", "correct": False},
                        {"letter": "C", "text": "What's your ARR?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder core motivation.",
                    "nextSurfaceText": "Final truth placeholder.",
                },
            ],
        },
        "activity_push_or_pause": {
            "scenarios": [
                {
                    "tension": "medium",
                    "situation": f"Placeholder: {topic}",
                    "correct": "pause",
                    "feedback": "Replace with generated feedback.",
                },
                {
                    "tension": "low",
                    "situation": "They named a clear deadline and asked for next steps.",
                    "correct": "push",
                    "feedback": "Replace with generated feedback.",
                },
            ],
        },
        "activity_wire_tap": {
            "prospectName": "Prospect",
            "prospectRole": "Role · Company",
            "signalBrief": f"Mark signals related to: {topic}",
            "totalDuration": 20,
            "lines": [
                {"speaker": "rep", "text": "Thanks for joining.", "t": 0},
                {
                    "speaker": "prospect",
                    "text": "We need to fix this before Q3.",
                    "t": 5,
                    "showSignalPulse": True,
                },
                {"speaker": "rep", "text": "Tell me more.", "t": 8},
                {
                    "speaker": "prospect",
                    "text": "What's the ballpark price?",
                    "t": 12,
                    "showSignalPulse": True,
                },
            ],
            "signals": [
                {"id": "s1", "t": 5, "label": "Urgency / timeline"},
                {"id": "s2", "t": 12, "label": "Price without value (red flag)"},
            ],
        },
        "activity_dressing_room": {
            "rounds": [
                {
                    "personality": "analytical",
                    "prospectName": "Alex Kim",
                    "role": "VP Ops · Placeholder Co",
                    "cues": [
                        "Asked for written proof before any call.",
                        "Wants definitions for metrics.",
                        "Prefers async review.",
                    ],
                    "correctItemIds": ["lead_data", "time", "ask_pitch"],
                },
                {
                    "personality": "driver",
                    "prospectName": "Jordan Cole",
                    "role": "CEO · Placeholder Co",
                    "cues": [
                        "Wants the point in 60 seconds.",
                        "No small talk.",
                        "Asks what's next.",
                    ],
                    "correctItemIds": ["lead_data", "give_control", "match_pace"],
                },
            ],
        },
    }
    return defaults.get(block_type, {"placeholder": True, "topic": topic})


# ============================================================
# MAIN GENERATOR CLASS
# ============================================================


class ContentGenerator:
    """
    Two-pass content generator for course modules.

    Pass 1: Plan — generate a content brief for each screen
    Pass 2: Generate — create each screen's content individually

    For modules with block_flow: uses the defined flow
    For modules without: falls back to default flow
    """

    def __init__(self, course_id: UUID, organization_id: UUID):
        self.course_id = course_id
        self.organization_id = organization_id
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        """Build company context from DNA."""
        return build_company_context(self.organization_id)

    async def generate_content(self, module_id: Optional[UUID] = None) -> dict:
        """Generate content for all modules or a specific module."""
        from app.features.hatch_courses.service import HatchCourseService

        company_context = self._get_company_context()
        generated_modules = []

        with get_db_session() as db:
            if module_id:
                mod = (
                    db.query(HatchModule)
                    .filter(
                        HatchModule.id == module_id,
                        HatchModule.course_id == self.course_id,
                    )
                    .first()
                )
                if not mod:
                    raise ValueError("Module not found for this course")
                modules = [mod]
            else:
                modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == self.course_id)
                    .order_by(HatchModule.order_index)
                    .all()
                )

            # Snapshot before regenerating
            service = HatchCourseService()
            for m in modules:
                if m.content_blocks:
                    try:
                        service.create_snapshot(m.id, trigger="content_regeneration")
                    except Exception as e:
                        logger.warning(f"Failed to snapshot module: {e}")

            # Generate each module
            for module in modules:
                await self._generate_module_content(db, module, company_context)
                module.status = "ready"

            db.flush()

            for module in modules:
                db.refresh(module)
                generated_modules.append(HatchCourseService._serialize_module(module))

        return {
            "modules_generated": len(generated_modules),
            "modules": generated_modules,
        }

    async def regenerate_single_block(self, module_id: UUID, block_id: UUID) -> dict:
        """Regenerate AI content for one block; leaves other blocks and order unchanged."""
        from app.features.hatch_courses.service import HatchCourseService

        company_context = self._get_company_context()

        with get_db_session() as db:
            module = (
                db.query(HatchModule)
                .filter(
                    HatchModule.id == module_id,
                    HatchModule.course_id == self.course_id,
                )
                .first()
            )
            if not module:
                raise ValueError("Module not found for this course")

            block = (
                db.query(HatchModuleContentBlock)
                .filter(
                    HatchModuleContentBlock.id == block_id,
                    HatchModuleContentBlock.module_id == module_id,
                )
                .first()
            )
            if not block:
                raise ValueError("Block not found for this module")

            service = HatchCourseService()
            try:
                service.create_snapshot(module.id, trigger="single_block_regeneration")
            except Exception as e:
                logger.warning("Failed to snapshot module before single-block regen: %s", e)

            blocks_sorted = sorted(
                module.content_blocks or [],
                key=lambda b: b.order_index,
            )
            idx = next((i for i, b in enumerate(blocks_sorted) if b.id == block_id), None)
            if idx is None:
                raise ValueError("Block not found in module ordering")

            block_type = block.block_type
            preceding_parts: List[str] = []
            for prev in blocks_sorted[:idx]:
                topic = (getattr(prev, "title", None) or "") or prev.block_type
                preceding_parts.append(f"Screen ({prev.block_type}): {topic}")
            preceding = "\n".join(preceding_parts[-3:]) if preceding_parts else ""

            logger.info(
                "Regenerating single block %s (%s) in module '%s'",
                block_id,
                block_type,
                module.title,
            )

            briefs = await plan_module_content(
                api_key=self.api_key,
                module_title=module.title,
                module_description=module.description or "",
                block_flow=[block_type],
                company_context=company_context,
            )
            brief = (
                briefs[0] if briefs else {"topic": f"Content for {block_type}", "key_points": []}
            )

            semaphore = asyncio.Semaphore(3)
            payload = await generate_single_screen(
                api_key=self.api_key,
                block_type=block_type,
                brief=brief,
                company_context=company_context,
                module_title=module.title,
                preceding_context=preceding,
                semaphore=semaphore,
            )

            block.content = payload
            if isinstance(payload, dict):
                t = payload.get("title")
                if isinstance(t, str) and t.strip():
                    block.title = t.strip()[:255]

            module.status = "ready"
            db.flush()
            db.refresh(block)
            db.refresh(module)

            serialized = HatchCourseService._serialize_module(module)

        return {
            "modules_generated": 1,
            "modules": [serialized],
        }

    async def _generate_module_content(self, db, module: HatchModule, company_context: str) -> None:
        """Generate all content for a single module using two-pass approach."""

        # Determine block flow
        block_flow = self._get_block_flow(module)

        logger.info(
            f"Generating module '{module.title}' with {len(block_flow)} screens: "
            f"{', '.join(block_flow)}"
        )

        # ── PASS 1: Plan ──
        logger.info(f"Pass 1: Planning content for '{module.title}'")
        briefs = await plan_module_content(
            api_key=self.api_key,
            module_title=module.title,
            module_description=module.description or "",
            block_flow=block_flow,
            company_context=company_context,
        )

        # ── PASS 2: Generate each screen ──
        logger.info(f"Pass 2: Generating {len(block_flow)} screens for '{module.title}'")

        semaphore = asyncio.Semaphore(3)
        preceding_parts = []
        blocks_data = []

        for idx, (block_type, brief) in enumerate(zip(block_flow, briefs)):
            preceding = "\n".join(preceding_parts[-3:])

            logger.info(f"  Screen {idx+1}/{len(block_flow)}: {block_type}")

            payload = await generate_single_screen(
                api_key=self.api_key,
                block_type=block_type,
                brief=brief,
                company_context=company_context,
                module_title=module.title,
                preceding_context=preceding,
                semaphore=semaphore,
            )

            blocks_data.append(
                {
                    "type": block_type,
                    "title": brief.get("topic", block_type),
                    "content": payload,
                }
            )

            preceding_parts.append(f"Screen {idx+1} ({block_type}): {brief.get('topic', '')}")

        # ── Write to DB ──
        db.query(HatchModuleContentBlock).filter(
            HatchModuleContentBlock.module_id == module.id
        ).delete()
        db.flush()

        for order, block_data in enumerate(blocks_data, start=1):
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type=block_data["type"],
                order_index=order,
                title=block_data.get("title"),
                content=block_data.get("content", {}),
            )
            db.add(block)

        db.flush()

        created_blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module.id)
            .order_by(HatchModuleContentBlock.order_index)
            .all()
        )

        tts_candidates = [
            block
            for block in created_blocks
            if block.block_type in ("situation_brief", "situation_brief_2")
        ]
        if tts_candidates:
            tts_semaphore = asyncio.Semaphore(2)

            async def _attach_tts(block: HatchModuleContentBlock) -> None:
                raw = block.content
                if not isinstance(raw, dict):
                    logger.warning(
                        "[TTS] Skipping block %s: content must be a dict for situation brief "
                        "(got %s), not overwriting",
                        block.id,
                        type(raw).__name__,
                    )
                    return
                payload = raw
                try:
                    async with tts_semaphore:
                        url = await generate_situation_brief_audio(payload, str(block.id))
                    if url:
                        payload["audio_url"] = url
                        block.content = payload
                        logger.info("[TTS] Audio generated for block %s", block.id)
                    else:
                        logger.warning(
                            "[TTS] Audio generation skipped/failed for block %s", block.id
                        )
                except Exception as exc:
                    logger.warning("[TTS] Unexpected error for block %s: %s", block.id, exc)

            await asyncio.gather(*[_attach_tts(block) for block in tts_candidates])
            db.flush()

        # Generate milestone + assessment if needed
        tasks = []
        if module.has_milestone_call:
            tasks.append(self._generate_milestone_config(module, company_context))
        if module.has_assessment_quiz:
            tasks.append(self._generate_assessment_config(module, company_context))

        if tasks:
            results = await asyncio.gather(*tasks)
            idx = 0
            if module.has_milestone_call:
                module.milestone_call_config = results[idx]
                idx += 1
            if module.has_assessment_quiz:
                module.assessment_quiz_config = results[idx]

        db.flush()
        logger.info(f"Module '{module.title}' generation complete.")

    def _get_block_flow(self, module: HatchModule) -> List[str]:
        """Get the block flow for a module. Falls back to default if not defined."""
        if getattr(module, "block_flow", None):
            flow = module.block_flow
            if isinstance(flow, list) and len(flow) > 0:
                return flow

        # Default flow for modules without block_flow
        return ["intro", "read", "read", "quiz", "complete"]

    async def _generate_milestone_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate milestone call configuration."""
        prompt = f"""Generate a milestone call scenario for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "scenario": "Detailed scenario description (2-3 sentences)",
    "persona_config": {{
        "name": "Realistic name",
        "role": "Prospect title",
        "disc_type": "D|I|S|C",
        "industry": "Industry",
        "company_type": "Company type",
        "background": "Brief background",
        "objection_patterns": ["Objection 1", "Objection 2"]
    }},
    "objectives": ["Objective 1", "Objective 2", "Objective 3"],
    "pass_criteria": "Description of what the rep must demonstrate",
    "duration_seconds": 300,
    "max_attempts": 3
}}"""

        try:
            return await _call_llm(
                api_key=self.api_key,
                messages=[
                    {
                        "role": "system",
                        "content": "Generate a realistic sales training call scenario. Return ONLY valid JSON.",
                    },
                    {"role": "user", "content": prompt},
                ],
            )
        except Exception as e:
            logger.error(f"Milestone config generation failed: {e}")
            return {
                "scenario": f"Practice scenario for {module.title}",
                "persona_config": {"name": "Alex Chen", "role": "VP Sales", "disc_type": "D"},
                "objectives": ["Demonstrate key skills from this module"],
                "pass_criteria": "Complete the call addressing the main objectives",
                "duration_seconds": 300,
                "max_attempts": 3,
            }

    async def _generate_assessment_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate assessment quiz configuration."""
        prompt = f"""Generate an assessment quiz for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "questions": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_index": 0,
            "explanation": "Why this is correct"
        }}
    ],
    "pass_threshold": 0.8,
    "max_attempts": 3
}}

Generate 5-8 questions testing real understanding, not trivia."""

        try:
            return await _call_llm(
                api_key=self.api_key,
                messages=[
                    {
                        "role": "system",
                        "content": "Generate assessment quiz questions. Return ONLY valid JSON.",
                    },
                    {"role": "user", "content": prompt},
                ],
            )
        except Exception as e:
            logger.error(f"Assessment config generation failed: {e}")
            return {
                "questions": [
                    {
                        "question": f"Placeholder question for {module.title}",
                        "options": ["Option A", "Option B", "Option C", "Option D"],
                        "correct_index": 0,
                        "explanation": "Placeholder explanation",
                    }
                ],
                "pass_threshold": 0.8,
                "max_attempts": 3,
            }
