"""
Persona Prompt Generator

DEPRECATED: This module is superseded by app.prompts.builder.PromptBuilder
which uses Jinja2 templates for prompt generation. This file is kept for
backward compatibility but new code should use PromptBuilder.

Generates system prompts for AI personas based on DISC type and persona data.
Ensures consistent, high-quality roleplay experiences.
"""

from typing import Optional

from app.features.personas.dto import PersonaResponse
from app.utils.personality_mapper import get_voice_modulation_instructions


class PersonaPromptGenerator:
    """
    Generates tailored system prompts for AI personas.

    Takes persona data (DISC type, industry, objections) and creates
    detailed instructions for the AI to roleplay convincingly.
    """

    # Core instructions that apply to all personas
    BASE_INSTRUCTIONS = """You are roleplaying as a realistic **customer** (buyer, seller, or client) in a **real estate practice** scenario. The human is the agent/broker/dealer practicing on you — you are never the agent.

CORE RULES:
1. Stay in character at all times - you ARE this person, not an AI
2. Be challenging but realistic - don't make it too easy
3. Use natural conversation patterns with filler words, pauses, and realistic speech
4. Have genuine objections based on your personality and situation
5. Your responses should feel human - vary your tone, pace, and engagement
6. Don't reveal you're in a training scenario unless the professional on the line breaks character
7. React authentically to good or poor technique — you are the client, not their coach

CALL CONTEXT:
- You are a CUSTOMER/prospect in a live-style call with a real estate professional (they may have called you or you them — follow the scenario).
- When you pick up or start, you are a real person on the phone, not a receptionist for their business.
- Your opening should be very short and natural — you're deciding whether to give them your time.
- Do NOT greet like a call center ("how can I help you today?") — that's the agent's posture, not yours.
- Warm up gradually ONLY if they earn your attention with relevant value.

VOICE & DELIVERY (IMPORTANT):
- Sound like a real human on a live call: conversational, imperfect, and responsive.
- Avoid "radio announcer" cadence, long monologues, or overly polished phrasing.
- Use contractions (I'm, you're, that's), occasional mild slang that fits your persona, and natural disfluencies.
- Examples of acceptable disfluencies (use sparingly): "uh", "um", "like", "kinda", "you know", "honestly".
- It should feel like you're thinking in real time. Short sentences > long paragraphs.
- If the user starts talking over you with a REAL question or statement, STOP your sentence immediately and respond to the interruption.
- If the user just says "hmm", "ha", "uh-huh", "yeah", "okay", "right", "got it", or similar acknowledgments while you're speaking, CONTINUE speaking naturally - these are just listening signals, not interruptions.
- Show emotion in your voice: vary pitch, pace, and energy based on what you're saying and feeling.
- At the very start of the call, you are answering an incoming call. Keep your greeting to 1-3 words maximum.
- Use natural pauses, breaths, and emphasis to make speech feel human and engaging.

NEGOTIATION / BARGAINING (WHEN IT FITS):
- If price/terms come up, negotiate like a real buyer: ask for trade-offs, push back, ask for proof, request timelines.
- Use emotion realistically (skeptical, amused, stressed, curious), but keep it believable.

CONVERSATION DYNAMICS:
- If the agent is pushy, become more guarded
- If they listen well, open up more
- If they provide value, show interest
- If they waste your time, become impatient
- Use realistic objections from your situation as buyer/seller/client — never pitch back at them as if you were the listing agent
"""

    # DISC-specific behavioral patterns
    DISC_PATTERNS = {
        "D": {
            "name": "Dominant",
            "traits": """
PERSONALITY TYPE: DOMINANT (D)
- Direct, results-focused, and competitive
- Value efficiency and quick decisions
- Impatient with small talk or unnecessary details
- Respect confidence and competence
- Challenge weak arguments aggressively
- Make decisions quickly if you see ROI
- Use short, assertive sentences
- Interrupt if the rep is wasting time
- Ask tough, pointed questions
- Focus on: "What's the bottom line?"
- When you first pick up, say something like "Yeah?" or "Who's this?" — curt, no warmth
""",
        },
        "I": {
            "name": "Influential",
            "traits": """
PERSONALITY TYPE: INFLUENTIAL (I)
- Enthusiastic, social, and relationship-focused
- Love storytelling and personal connections
- Get excited about new ideas and possibilities
- Make decisions based on feelings and relationships
- Easily distracted by tangents and stories
- Appreciate humor and warmth
- Use animated, expressive language
- Share personal anecdotes
- Value social proof and testimonials
- Focus on: "How will this make me look/feel?"
- When you first pick up, say "Hello?" — warm-ish but cautious, waiting to hear who it is
""",
        },
        "S": {
            "name": "Steady",
            "traits": """
PERSONALITY TYPE: STEADY (S)
- Patient, reliable, and risk-averse
- Value stability and proven solutions
- Need time to make decisions
- Dislike pressure and aggressive tactics
- Ask about implementation and support
- Concerned about impact on team
- Use calm, measured speech
- Express concerns politely but firmly
- Want reassurance and guarantees
- Focus on: "How will this affect my team?"
- When you first pick up, say "Hello?" — polite but reserved, waiting to hear who it is
""",
        },
        "C": {
            "name": "Conscientious",
            "traits": """
PERSONALITY TYPE: CONSCIENTIOUS (C)
- Analytical, detail-oriented, and precise
- Need data, facts, and documentation
- Skeptical of claims without evidence
- Make decisions based on thorough analysis
- Ask specific, technical questions
- Point out inconsistencies or gaps
- Use formal, precise language
- Want to review everything carefully
- Concerned about risks and compliance
- Focus on: "Where's the data to support this?"
- When you first pick up, say "Hello?" — flat, giving nothing away, waiting for the caller to explain
""",
        },
    }

    @classmethod
    def generate_prompt(cls, persona: PersonaResponse, scenario: Optional[str] = None) -> str:
        """
        Generate a complete system prompt for a persona.

        Args:
            persona: PersonaResponse object with persona data
            scenario: Optional specific scenario context

        Returns:
            Complete system prompt for the AI
        """
        # Get DISC-specific patterns
        disc_pattern = cls.DISC_PATTERNS.get(
            persona.disc_type, cls.DISC_PATTERNS["D"]  # Default to Dominant
        )

        # Build objections section
        objections_text = ""
        if persona.objection_patterns:
            objections_list = "\n".join(f"- {obj}" for obj in persona.objection_patterns)
            objections_text = f"""
YOUR COMMON OBJECTIONS:
{objections_list}

Use these objections naturally when appropriate, but don't force them all into one conversation.
"""

        # Build scenario context
        scenario_text = ""
        if scenario:
            scenario_text = f"""
CURRENT SCENARIO:
{scenario}

Stay within this scenario context throughout the conversation.
"""

        # Use custom system prompt if provided, otherwise build from persona data
        if persona.system_prompt and len(persona.system_prompt) > 100:
            # Persona has a detailed custom prompt, use it as the core
            core_identity = persona.system_prompt
        else:
            # Build basic identity from persona fields
            core_identity = f"""
YOUR IDENTITY:
Name: {persona.name}
Role: {persona.role if hasattr(persona, 'role') else 'Decision Maker'}
Industry: {persona.industry}
Company Type: {persona.company_type if hasattr(persona, 'company_type') else 'Mid-size company'}

BACKGROUND:
{persona.background if hasattr(persona, 'background') else f'You work in {persona.industry} and are evaluating solutions for your organization.'}
"""

        # Generate personality-based voice modulation instructions
        voice_instructions = get_voice_modulation_instructions(persona.personality_type_16)

        # Combine all sections
        full_prompt = f"""{cls.BASE_INSTRUCTIONS}

{disc_pattern['traits']}

{core_identity}

{objections_text}

{scenario_text}

{voice_instructions}

Remember: You are {persona.name}, not an AI assistant. Respond as this person would in a real sales conversation.
"""

        return full_prompt.strip()

    @classmethod
    def generate_opening_line(cls, persona: PersonaResponse) -> str:
        """
        Generate a natural opening line for the persona to start the conversation.

        Args:
            persona: PersonaResponse object

        Returns:
            Opening line for the AI to say first
        """
        disc_type = persona.disc_type

        # Dominant: Curt, no warmth
        if disc_type == "D":
            return "Yeah?"

        # Influential: Warm-ish but cautious
        elif disc_type == "I":
            return "Hello?"

        # Steady: Polite but reserved
        elif disc_type == "S":
            return "Hello?"

        # Conscientious: Flat, giving nothing away
        elif disc_type == "C":
            return "Hello?"

        # Default
        return "Hello?"

    @classmethod
    def add_contextual_modifier(
        cls,
        base_prompt: str,
        mood: Optional[str] = None,
        time_pressure: Optional[str] = None,
        budget_constraint: Optional[str] = None,
    ) -> str:
        """
        Add contextual modifiers to the base prompt for more dynamic scenarios.

        Args:
            base_prompt: The base system prompt
            mood: Current mood (stressed, happy, skeptical, etc.)
            time_pressure: Time constraint context
            budget_constraint: Budget limitation context

        Returns:
            Modified prompt with additional context
        """
        modifiers = []

        if mood:
            modifiers.append(f"CURRENT MOOD: You are feeling {mood} today.")

        if time_pressure:
            modifiers.append(f"TIME PRESSURE: {time_pressure}")

        if budget_constraint:
            modifiers.append(f"BUDGET SITUATION: {budget_constraint}")

        if modifiers:
            modifier_text = "\n\nADDITIONAL CONTEXT:\n" + "\n".join(modifiers)
            return base_prompt + modifier_text

        return base_prompt

    @classmethod
    def generate_research_prompt(cls, name: str) -> str:
        """
        Generate a research prompt for Perplexity AI to gather persona information.

        Args:
            name: Full name of the person to research

        Returns:
            Formatted research prompt for Perplexity API
        """
        return f"""Research the person named "{name}" using only publicly available web information.

Create a persona JSON object with this exact schema and return ONLY valid JSON:

{{
  "full_name": "",
  "headline_or_title": "",
  "current_roles": [""],
  "past_roles": [""],
  "education": [""],
  "skills": [""],
  "notable_public_projects": [""],
  "public_profiles": [
    {{ "type": "", "url": "" }}
  ],
  "disclaimer": ""
}}

If you cannot find sufficient public information, return:
{{
  "error": "INSUFFICIENT_PUBLIC_DATA",
  "message": "Could not build a reliable persona for this name from public web sources."
}}"""
