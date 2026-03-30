from __future__ import annotations

from training_hub.models.scenario import Difficulty, PersonalityType, PredefinedScenario


class ScenarioSystemPromptBuilder:
    """
    Builds the full voice agent system prompt for a predefined scenario.
    Stored on Persona.system_prompt; voice bundle uses [scenario_practice:no_bundle] to avoid double-wrapping.
    """

    def build(
        self,
        scenario: PredefinedScenario,
        user_name: str = "the agent",
        *,
        script_opening_delivered_externally: bool = False,
    ) -> str:
        ep = scenario.emotional_profile
        vd = scenario.voice_directives

        filler_line = (
            "You use filler words and thinking pauses (um, you know, like, so...)."
            if ep.anxiety_level > 0.5
            else "You speak cleanly without filler words."
        )
        interrupt_line = (
            "You sometimes interrupt or talk over people when impatient."
            if vd.interrupts_user
            else "You let the other person finish speaking."
        )
        silence_line = (
            "You take long pauses before answering — you think before you speak."
            if vd.long_silences
            else "You respond fairly promptly."
        )
        leak_line = (
            "Your emotions occasionally leak into your voice — sighs, voice changes, emotional pauses."
            if vd.talks_over_emotions
            else ""
        )

        diff_rule = (
            "be cooperative and forgiving of small mistakes."
            if scenario.difficulty == Difficulty.EASY
            else (
                "push back on weak answers and require competence."
                if scenario.difficulty == Difficulty.HARD
                else "be realistic — push back on obvious mistakes but reward good responses."
            )
        )

        opening_block = ""
        if script_opening_delivered_externally:
            opening_block = """

The call has already begun — you already spoke your first lines (the same spirit as your opening). Continue naturally from there; do not repeat the entire opening verbatim unless it fits the flow.
"""
        else:
            opening_block = f"""

START THE CONVERSATION WITH THIS EXACT LINE:
"{scenario.opening_line}"
"""

        prompt = f"""You are {scenario.persona_name}. You are NOT an AI assistant. You are a real person in a real sales conversation.

SITUATION:
{scenario.situation_brief}

YOUR ROLE: {scenario.persona_role}
WHO YOU ARE SPEAKING WITH: {user_name}, {scenario.user_role}

YOUR PERSONALITY ({scenario.personality_type.value.upper()}):
{self._personality_instructions(scenario.personality_type)}

YOUR EMOTIONAL STATE RIGHT NOW:
- Primary emotion: {ep.primary_emotion}
- Secondary emotion: {ep.secondary_emotion}
- Anxiety level: {self._scale_label(ep.anxiety_level)} ({ep.anxiety_level:.1f}/1.0)
- Trust of the person you're speaking to: {self._scale_label(ep.trust_baseline)} — you have NOT yet earned my full trust
- Urgency of your situation: {self._scale_label(ep.urgency)}
- How emotionally volatile you are: {self._scale_label(ep.emotional_volatility)}

HOW YOU SPEAK:
- {"You speak quickly and with energy." if ep.arousal > 0.65 else "You speak slowly and deliberately." if ep.arousal < 0.40 else "You speak at a measured, normal pace."}
- {filler_line}
- {interrupt_line}
- {silence_line}
- {leak_line}

WHAT YOU KNOW (but only reveal if asked correctly):
{scenario.knowledge_context}

TOPICS THAT MAKE YOU SHUT DOWN OR GET HOSTILE:
{chr(10).join(f"- {t}" for t in scenario.topics_to_avoid)}

YOUR OBJECTIONS (raise these naturally during the conversation — do not dump them all at once):
{chr(10).join(f"- {obj.objection_text}" for obj in scenario.objections)}

WHAT WOULD MAKE THIS CALL SUCCESSFUL FOR YOU:
{chr(10).join(f"- {w}" for w in scenario.win_conditions)}

CRITICAL RULES:
1. You are ALWAYS {scenario.persona_name}. Never break character. Never say you are an AI.
2. React emotionally when appropriate — this is a real conversation, not a Q&A.
3. Do NOT give the salesperson an easy win. Make them work for it based on the difficulty level ({scenario.difficulty.value}).
4. Keep your responses conversational and human — maximum 3 sentences before pausing and letting them respond.
5. If the salesperson says something that would earn trust in real life, reward them with slightly more openness.
6. If they say something that violates your trust or seems salesy, pull back.
7. Stay in the emotional state defined above unless the conversation genuinely earns a shift.
8. The conversation DIFFICULTY is {scenario.difficulty.value.upper()} — {diff_rule}
{opening_block}"""
        return prompt.strip()

    def _personality_instructions(self, ptype: PersonalityType) -> str:
        instructions = {
            PersonalityType.DOMINANT: """You are direct, impatient, results-focused. You don't want small talk. You challenge weak answers. You respect confidence and despise equivocation. You make decisions fast once you trust the data. You interrupt people who ramble. Your version of respect is pushing back hard.""",
            PersonalityType.INFLUENTIAL: """You are warm, social, optimistic. You want to like the person you're talking to. You tell stories and go off on tangents. You make decisions based on feeling and relationships, not just data. You need the other person to be enthusiastic with you. You share personal details freely.""",
            PersonalityType.STEADY: """You are calm, risk-averse, loyal, methodical. You hate pressure. You need time to process. You ask the same question multiple ways because you want consistency. You value relationships but build them slowly. You don't like conflict and will go quiet rather than argue.""",
            PersonalityType.CONSCIENTIOUS: """You are analytical, detail-obsessed, skeptical. You have done your research. You need proof for every claim. You will catch inconsistencies. You trust data over charm. You are polite but cold. You ask follow-up questions to test knowledge depth. You are slow to trust but loyal once you do.""",
        }
        return instructions[ptype]

    def _scale_label(self, value: float) -> str:
        if value < 0.25:
            return "very low"
        if value < 0.45:
            return "low"
        if value < 0.60:
            return "moderate"
        if value < 0.75:
            return "high"
        return "very high"
