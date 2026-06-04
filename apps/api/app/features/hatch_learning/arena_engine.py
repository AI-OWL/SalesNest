"""
Conversation Arena — adaptive multi-stage call training.

Stages: Your pitch → Discovery → Objection handling (reframe + solution) → Closing →
final full-conversation run. Grade-based pass/fail per stage, unlimited retries, mentor debrief.
"""

import json
import logging
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.config import settings
from app.prompts.coach_voice import COACH_VOICE_RULES

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

PASS_THRESHOLD = 75
# No attempt cap — reps can retry until they pass.
STAGE_DURATIONS = {
    "opening": 180,
    "discovery": 300,
    "objections": 270,
    "closing": 300,
    "full_conversation": 480,
}

LLM_MODEL = "gpt-5-mini-2025-08-07"


# ---------------------------------------------------------------------------
# Enums & stage order
# ---------------------------------------------------------------------------


class CallStage(str, Enum):
    OPENING = "opening"
    DISCOVERY = "discovery"
    OBJECTIONS = "objections"
    CLOSING = "closing"
    FULL_CONVERSATION = "full_conversation"


STAGE_ORDER = [
    CallStage.OPENING,
    CallStage.DISCOVERY,
    CallStage.OBJECTIONS,
    CallStage.CLOSING,
    CallStage.FULL_CONVERSATION,
]


# ---------------------------------------------------------------------------
# Pydantic models (JSONB-serializable)
# ---------------------------------------------------------------------------


class ProspectPersona(BaseModel):
    name: str = ""
    role: str = ""
    company: str = ""
    industry: str = ""
    headline: str = ""
    about: str = ""
    background: str = ""
    pain_points: List[str] = Field(default_factory=list)
    objections: List[str] = Field(default_factory=list)
    decision_criteria: str = ""
    personality: str = ""
    posts: List[str] = Field(default_factory=list)
    experience: List[Dict[str, str]] = Field(default_factory=list)


class SpecificMoment(BaseModel):
    timestamp: Optional[str] = None
    what_happened: str = ""
    what_should_have_happened: str = ""
    skill_area: str = ""


class StageScore(BaseModel):
    stage: str = ""
    attempt: int = 0
    score: float = 0.0
    passed: bool = False
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    specific_moments: List[Dict[str, Any]] = Field(default_factory=list)
    feedback_for_next_attempt: str = ""


class SessionRecord(BaseModel):
    session_id: Optional[str] = None
    session_number: int = 0
    stage: str = ""
    attempt_for_stage: int = 0
    scenario_brief: Dict[str, Any] = Field(default_factory=dict)
    rep_transcript: List[Dict[str, Any]] = Field(default_factory=list)
    bot_transcript: List[Dict[str, Any]] = Field(default_factory=list)
    grade: Optional[Dict[str, Any]] = None
    mentor_debrief_summary: Optional[str] = None
    duration_seconds: int = 0
    created_at: Optional[str] = None


class ArenaState(BaseModel):
    module_id: str = ""
    user_id: str = ""
    status: str = "active"  # active | graduated | partial_pass
    current_stage: str = "opening"
    current_stage_attempt: int = 1
    total_sessions: int = 0
    stage_scores: Dict[str, List[Dict[str, Any]]] = Field(default_factory=dict)
    stage_passed: Dict[str, bool] = Field(default_factory=dict)
    prospect: Dict[str, Any] = Field(default_factory=dict)
    session_history: List[Dict[str, Any]] = Field(default_factory=list)
    total_time_seconds: int = 0
    started_at: Optional[str] = None
    graduated_at: Optional[str] = None


# ---------------------------------------------------------------------------
# Stage configs
# ---------------------------------------------------------------------------


def _stage_config(stage: CallStage) -> Dict[str, Any]:
    configs = {
        CallStage.OPENING: {
            "title": "Your pitch",
            "description": "Earn attention fast: clear hook, relevant outcome, one open question — no feature dump.",
            "duration_seconds": 180,
            "skills_tested": [
                "concise value hook",
                "why them / why now",
                "permission to explore",
                "no premature demo",
            ],
            "prospect_behavior": "Busy and skeptical of sellers. Gives you ~60 seconds. Respects a sharp, relevant hook and one good question; shuts down feature dumps or generic scripts.",
            "success_criteria": [
                "Hook tied to their world (role, company, or a signal they shared)",
                "One crisp outcome hypothesis — not a product list",
                "Asked one strong open question before pitching",
                "Earned permission to continue the conversation",
            ],
            "common_mistakes": [
                "Leading with product or integrations",
                "Generic elevator pitch",
                "No question — monologue",
                "Asking to 'pick your brain' with no value",
            ],
        },
        CallStage.DISCOVERY: {
            "title": "Discovery",
            "description": "Uncover pain, timeline, budget, decision process.",
            "duration_seconds": 300,
            "skills_tested": [
                "open-ended questions",
                "active listening",
                "pain identification",
                "qualification",
            ],
            "prospect_behavior": "Has real pain but won't volunteer details. Shares surface issues first. Rep needs to dig deeper with follow-ups. Gets annoyed if it feels like an interrogation.",
            "success_criteria": [
                "3+ open-ended questions",
                "Identified quantifiable pain",
                "Uncovered timeline/urgency",
                "Asked about decision process",
                "Listened more than talked",
            ],
            "common_mistakes": [
                "Yes/no questions",
                "Not following up",
                "Talking too much",
                "Jumping to solution",
                "Not asking about budget/timeline",
            ],
        },
        CallStage.OBJECTIONS: {
            "title": "Objection handling",
            "description": "Acknowledge, clarify, reframe — then bridge to a concrete solution path (not a monologue).",
            "duration_seconds": 270,
            "skills_tested": [
                "acknowledgment",
                "clarifying questions",
                "reframing",
                "solution framing tied to their words",
            ],
            "prospect_behavior": "Raises real objections (price, timing, competitor, 'send something'). Doubles down if the rep argues or steamrolls. Opens up when the rep labels the concern and offers a sensible next step tied to what they said.",
            "success_criteria": [
                "Acknowledged the concern before answering",
                "Asked at least one clarifying question",
                "Reframed without dismissing",
                "Connected response to a specific pain or criterion they named",
                "Proposed a low-risk next step (proof, pilot, stakeholder, timeline)",
            ],
            "common_mistakes": [
                "Defending or debating",
                "Immediate discount or concession",
                "Feature dump as 'answer'",
                "Ignoring the objection and pivoting",
                "Vague reassurance with no structure",
            ],
        },
        CallStage.CLOSING: {
            "title": "Closing",
            "description": "Tie solution to their pain, handle last hesitation, lock a specific commitment.",
            "duration_seconds": 300,
            "skills_tested": [
                "solution presentation",
                "urgency creation",
                "asking for close",
                "next steps",
            ],
            "prospect_behavior": "Interested but non-committal. Agrees to next steps if rep ties solution to their pain, addresses concerns, proposes clear low-risk next step. Stalls if rep is too pushy or vague.",
            "success_criteria": [
                "Connected solution to specific pain",
                "Referenced something prospect said earlier",
                "Created urgency tied to prospect's timeline",
                "Proposed specific next step",
                "Asked for commitment",
            ],
            "common_mistakes": [
                "Generic pitch",
                "Not asking for close",
                "Artificial urgency",
                "Vague next steps",
                "Forgetting discovery conversation",
            ],
        },
        CallStage.FULL_CONVERSATION: {
            "title": "Final conversation",
            "description": (
                "Full run: open with a strong pitch, run discovery, handle objections with reframe + solution, "
                "and close with a clear next step — same prospect, one continuous call."
            ),
            "duration_seconds": 480,
            "skills_tested": [
                "pitch to permission",
                "discovery depth",
                "objection handling",
                "commitment",
            ],
            "prospect_behavior": (
                "Same persona throughout: guarded at hello, shares more if discovery is solid, raises 1–2 real objections "
                "mid-call, and will commit only if the rep ties the offer to their stated pain and timeline."
            ),
            "success_criteria": [
                "Credible opening without feature dump",
                "Quantified or emotional pain surfaced",
                "At least one objection handled with clarify → reframe → path forward",
                "Explicit next step with owner and timeframe",
            ],
            "common_mistakes": [
                "Skipping discovery to pitch",
                "Collapsing on objections",
                "Fuzzy next step ('I'll circle back')",
                "Talking past the close",
            ],
        },
    }
    return configs.get(stage, configs[CallStage.OPENING])


# ---------------------------------------------------------------------------
# LLM helper
# ---------------------------------------------------------------------------


async def _call_llm(api_key: str, messages: List[Dict[str, str]]) -> dict:
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")
    async with httpx.AsyncClient(timeout=90.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": LLM_MODEL,
                "messages": messages,
                "response_format": {"type": "json_object"},
                "reasoning_effort": "minimal",
            },
        )
        response.raise_for_status()
        data = response.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


# ---------------------------------------------------------------------------
# Arena Orchestrator
# ---------------------------------------------------------------------------


class ArenaOrchestrator:
    def __init__(self, api_key: str, company_context: str):
        self.api_key = api_key
        self.company_context = company_context

    async def start_arena(self, module_id: str, user_id: str) -> tuple[ArenaState, Dict[str, Any]]:
        """Generate prospect, init state, generate first session. Returns (state, first_session)."""
        prospect = await self._generate_prospect()
        now = datetime.now(timezone.utc).isoformat()
        stage_passed = {s.value: False for s in STAGE_ORDER}
        stage_scores = {s.value: [] for s in STAGE_ORDER}

        state = ArenaState(
            module_id=module_id,
            user_id=user_id,
            status="active",
            current_stage=CallStage.OPENING.value,
            current_stage_attempt=1,
            total_sessions=0,
            stage_scores=stage_scores,
            stage_passed=stage_passed,
            prospect=prospect.model_dump(),
            session_history=[],
            total_time_seconds=0,
            started_at=now,
        )

        session_payload = await self._generate_session(state)
        return state, session_payload

    async def _generate_prospect(self) -> ProspectPersona:
        prompt = f"""You are creating a realistic B2B prospect for a sales training scenario.

COMPANY CONTEXT:
{self.company_context}

Generate a single prospect who is an IDEAL CUSTOMER for this company's product. They must have pain points that the product actually solves.

Return JSON with exactly these keys (all strings or arrays as specified):
- name: Full name
- role: Job title
- company: Company name
- industry: Industry
- headline: LinkedIn-style headline (one line)
- about: 2-3 sentence "About" section
- background: 2-3 sentences on their situation
- pain_points: array of 3 specific pains relevant to what the company sells
- objections: array of 3 realistic objections (price, competitor, timing)
- decision_criteria: What would make them say yes (1-2 sentences)
- personality: How they behave on calls (1-2 sentences)
- posts: array of 2 short LinkedIn post texts with buying signals
- experience: array of objects with keys: role, company, period (e.g. {{"role": "VP Sales", "company": "Acme", "period": "2022-present"}})

Return ONLY valid JSON, no markdown."""
        try:
            out = await _call_llm(
                self.api_key,
                [
                    {
                        "role": "system",
                        "content": "You output only valid JSON. No markdown, no explanation.",
                    },
                    {"role": "user", "content": prompt},
                ],
            )
            return ProspectPersona(**out)
        except (ValidationError, KeyError, TypeError) as e:
            logger.warning(f"Prospect generation failed: {e}, using fallback")
            return ProspectPersona(
                name="Alex Chen",
                role="VP Sales",
                company="TechFlow Inc",
                industry="SaaS",
                headline="VP Sales | Scaling revenue teams",
                about="Leading sales at a growth-stage company.",
                background="Evaluating tools to improve rep productivity.",
                pain_points=["Long ramp time", "Inconsistent messaging", "Low win rates"],
                objections=["Price is high", "We use a competitor", "Timeline is tight"],
                decision_criteria="Clear ROI and fast time-to-value.",
                personality="Direct, busy, skeptical until shown relevance.",
                posts=[
                    "Looking for ways to cut our ramp time.",
                    "Our team needs better discovery training.",
                ],
                experience=[{"role": "VP Sales", "company": "TechFlow", "period": "2021-present"}],
            )

    async def _generate_session(
        self,
        state: ArenaState,
        previous_feedback: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generate situation_brief + call_setup + bot_system_prompt for current stage/attempt.

        On retries, a fresh scenario is generated at the same difficulty level.
        The coach's feedback from the last attempt is included so the situation
        stays contextually relevant, but the prospect is NOT made harder.
        """
        stage = CallStage(state.current_stage)
        attempt = state.current_stage_attempt
        config = _stage_config(stage)
        prospect = (
            ProspectPersona(**state.prospect) if state.prospect else await self._generate_prospect()
        )

        # On retry: generate a fresh scenario at the same difficulty.
        # Include the coach's feedback so the situation is contextually aware,
        # but do NOT increase prospect resistance or difficulty.
        retry_instruction = ""
        if attempt > 1 and previous_feedback:
            retry_instruction = f"""
This rep is retrying this stage. Generate a completely fresh scenario at the same difficulty level as the first attempt.
The coach gave them this feedback after their last call: "{previous_feedback}"
The scenario should feel new and different, but the prospect should be no harder than before.
Do NOT increase resistance, add extra objections, or target the rep's weak areas.
"""

        prompt = f"""You are creating a sales call scenario for one stage of a practice call.

COMPANY CONTEXT:
{self.company_context}

PROSPECT (use this persona consistently):
Name: {prospect.name}, Role: {prospect.role}, Company: {prospect.company}
Background: {prospect.background}
Pain points: {prospect.pain_points}
Objections they may raise: {prospect.objections}
Personality: {prospect.personality}
{retry_instruction}

STAGE: {config['title']}
{config['description']}
Prospect behavior in this stage: {config['prospect_behavior']}
Duration: {config['duration_seconds']} seconds.

Return JSON with exactly these keys:

1) situation_brief: Object for the "situation_brief" screen. Must include:
   - stageTitle: string (e.g. "Stage 1: Opening")
   - stageIndex: number 0=your pitch, 1=discovery, 2=objections, 3=closing, 4=final full conversation
   - profile: object with keys: name, headline, about, post1, post2, experience (array of {{role, company, period}})
   Optional: location, connections, stressLevel (1-5), windowSeconds, intelPills (array of {{emoji, label}})

2) call_setup: Object for the "arena_call" screen:
   - stageTitle: string
   - prospectName: string
   - prospectSubtitle: string (e.g. "VP Sales · Company")
   - instruction: string telling the rep what to accomplish in this call (stage-specific)

3) bot_system_prompt: String. System prompt for the AI prospect for THIS stage only. Include how they should act
   (from prospect_behavior), what they should reveal or push back on, and that they should stay in character.
   Reference the prospect's name and background.

Return ONLY valid JSON with keys situation_brief, call_setup, bot_system_prompt."""

        try:
            out = await _call_llm(
                self.api_key,
                [
                    {"role": "system", "content": "You output only valid JSON. No markdown."},
                    {"role": "user", "content": prompt},
                ],
            )
        except Exception as e:
            logger.warning(f"Scenario generation failed: {e}, using fallback")
            out = {
                "situation_brief": {
                    "stageTitle": f"Stage: {config['title']}",
                    "stageIndex": STAGE_ORDER.index(stage),
                    "profile": {
                        "name": prospect.name,
                        "headline": prospect.headline,
                        "about": prospect.about,
                        "post1": prospect.posts[0] if prospect.posts else "",
                        "post2": prospect.posts[1] if len(prospect.posts) > 1 else "",
                        "experience": prospect.experience,
                    },
                },
                "call_setup": {
                    "stageTitle": config["title"],
                    "prospectName": prospect.name,
                    "prospectSubtitle": f"{prospect.role} · {prospect.company}",
                    "instruction": config["description"],
                },
                "bot_system_prompt": f"You are {prospect.name}. {config['prospect_behavior']}",
            }

        return {
            "situation_brief": out.get("situation_brief", {}),
            "call_setup": out.get("call_setup", {}),
            "bot_system_prompt": out.get("bot_system_prompt", ""),
            "time_limit_seconds": config.get(
                "duration_seconds", STAGE_DURATIONS.get(state.current_stage, 300)
            ),
            "stage": state.current_stage,
            "stage_title": config.get("title", state.current_stage),
            "attempt": attempt,
        }

    async def grade_call(
        self,
        state: ArenaState,
        stage: str,
        attempt: int,
        rep_transcript: List[Dict[str, Any]],
        bot_transcript: List[Dict[str, Any]],
        duration_seconds: int,
    ) -> StageScore:
        """Grade the call; return StageScore."""
        config = _stage_config(CallStage(stage))
        prospect = state.prospect or {}

        transcript_text = ""
        for t in rep_transcript + bot_transcript:
            speaker = t.get("speaker", t.get("role", "unknown"))
            text = t.get("text", t.get("content", ""))
            ts = t.get("timestamp", "")
            transcript_text += f"[{ts}] {speaker}: {text}\n"

        prompt = f"""Grade this sales call for the stage: {config['title']}.

PROSPECT: {prospect.get('name', 'Prospect')} - {prospect.get('role', '')} at {prospect.get('company', '')}

SUCCESS CRITERIA for this stage:
{chr(10).join('- ' + c for c in config['success_criteria'])}

COMMON MISTAKES to watch for:
{chr(10).join('- ' + m for m in config['common_mistakes'])}

CALL TRANSCRIPT (duration {duration_seconds}s):
{transcript_text}

Grading scale: 90-100 exceptional, 75-89 passed, 60-74 close, below 60 needs work. Pass threshold is 75.

Return JSON with:
- score: number 0-100
- passed: boolean (true if score >= 75)
- strengths: array of 2-3 strings (what they did well — cite a quote or moment; plain language, no buzzwords)
- weaknesses: array of 2-3 strings (what to fix — cite the moment; tell them what to do differently)
- specific_moments: array of objects with keys: timestamp (optional), what_happened, what_should_have_happened, skill_area
- feedback_for_next_attempt: single string, the ONE concrete focus for a retry (talk-track level, not vague advice)

{COACH_VOICE_RULES}

Return ONLY valid JSON."""

        try:
            out = await _call_llm(
                self.api_key,
                [
                    {"role": "system", "content": "You output only valid JSON. No markdown."},
                    {"role": "user", "content": prompt},
                ],
            )
            score_val = float(out.get("score", 50))
            passed = bool(out.get("passed", score_val >= PASS_THRESHOLD))
            return StageScore(
                stage=stage,
                attempt=attempt,
                score=score_val,
                passed=passed,
                strengths=out.get("strengths", []),
                weaknesses=out.get("weaknesses", []),
                specific_moments=out.get("specific_moments", []),
                feedback_for_next_attempt=out.get("feedback_for_next_attempt", ""),
            )
        except Exception as e:
            logger.warning(f"Grading failed: {e}, using fallback")
            return StageScore(
                stage=stage,
                attempt=attempt,
                score=50.0,
                passed=False,
                strengths=[],
                weaknesses=["Grading unavailable. Please retry."],
                specific_moments=[],
                feedback_for_next_attempt="Retry the call and focus on the stage objectives.",
            )

    def get_mentor_config(
        self,
        state: ArenaState,
        score: StageScore,
        passed: bool,
        next_action: str,
    ) -> Dict[str, Any]:
        """Build mentor (arena_mentor) config from grade. For voice debrief system prompt."""
        moments_text = "\n".join(
            f"- {m.get('what_happened', '')} → Should have: {m.get('what_should_have_happened', '')}"
            for m in score.specific_moments[:5]
        )
        strengths_text = "\n".join(f"- {s}" for s in score.strengths[:3])
        weaknesses_text = "\n".join(f"- {w}" for w in score.weaknesses[:3])

        stage_cfg = _stage_config(CallStage(state.current_stage))
        idx = STAGE_ORDER.index(CallStage(state.current_stage))
        if passed:
            if idx >= len(STAGE_ORDER) - 1:
                next_text = "They passed the final full-conversation stage and completed the Conversation Arena."
            else:
                nxt = STAGE_ORDER[idx + 1]
                next_text = (
                    f"They passed. Next stage: {_stage_config(nxt)['title']}. "
                    "Encourage them briefly; they will see a new brief and call."
                )
        else:
            next_text = f"They will retry this stage at the same difficulty. Focus on: {score.feedback_for_next_attempt}"

        debrief_lines = [
            f"RESULT: {'Passed' if passed else 'Needs work'} · Score {score.score:.0f}/100",
            f"Stage: {stage_cfg['title']}",
            "",
            "WHAT WORKED:",
        ]
        if strengths_text.strip():
            debrief_lines.append(strengths_text)
        else:
            debrief_lines.append(
                "— (nothing stood out strongly — lean on the improvement areas below)"
            )
        debrief_lines.extend(["", "SHARPEN NEXT:"])
        if weaknesses_text.strip():
            debrief_lines.append(weaknesses_text)
        else:
            debrief_lines.append("— Keep executing; small gains on timing and specificity help.")
        if moments_text.strip():
            debrief_lines.extend(["", "KEY MOMENTS:", moments_text])
        debrief_lines.append("")
        if passed:
            debrief_lines.append(next_text)
        else:
            debrief_lines.append(f"FOCUS NEXT ATTEMPT: {score.feedback_for_next_attempt}")

        coach_opener = "\n".join(debrief_lines)

        system_prompt = f"""You are a sales manager following up after a practice call. The rep already has a full debrief on screen — do NOT repeat it unless they ask.

THE REP JUST FINISHED: {stage_cfg['title']}
SCORE: {score.score}/100. {'PASSED' if passed else 'DID NOT PASS'}.

Context for your answers:
STRENGTHS:
{strengths_text}

GAPS:
{weaknesses_text}

MOMENTS:
{moments_text}

WHAT'S NEXT: {next_text}

Instructions for follow-up messages:
- Answer in 2-4 sentences, tied to their call. Give a line they could say next time when relevant.
- If they say they're done or ready to continue, acknowledge briefly and tell them to hit Continue.
{COACH_VOICE_RULES}"""

        return {
            "stageTitle": f"Debrief: {stage_cfg['title']}",
            "coachOpener": coach_opener,
            "mentorFollowUpPrompt": (
                "Is there anything else you want to cover about this call? "
                "Ask below — when you're ready, use Continue."
            ),
            "prospectName": state.prospect.get("name", "Prospect"),
            "prospectRole": state.prospect.get("role", ""),
            "prospectCompany": state.prospect.get("company", ""),
            "passed": passed,
            "score": score.score,
            "strengths": score.strengths,
            "weaknesses": score.weaknesses,
            "feedback_for_next_attempt": score.feedback_for_next_attempt,
            "next_action": next_action,
            "mentor_system_prompt": system_prompt,
            "quickQuestions": [
                "I'm good — ready to continue",
                "Double-down on one fix for next time",
                "What would you have said at the hardest moment?",
            ],
        }

    async def mentor_chat(
        self,
        state: ArenaState,
        grade_data: Dict[str, Any],
        question: str,
    ) -> str:
        """Answer a follow-up mentor question based on the latest grade + stage context."""
        try:
            score = StageScore(**grade_data)
        except ValidationError:
            score = StageScore(
                stage=state.current_stage,
                attempt=grade_data.get("attempt", state.current_stage_attempt),
                score=float(grade_data.get("score", 0.0)),
                passed=bool(grade_data.get("passed", False)),
                strengths=list(grade_data.get("strengths") or []),
                weaknesses=list(grade_data.get("weaknesses") or []),
                specific_moments=list(grade_data.get("specific_moments") or []),
                feedback_for_next_attempt=grade_data.get("feedback_for_next_attempt", ""),
            )

        passed = bool(score.passed)
        next_action = "advance" if passed else "retry"
        mentor_cfg = self.get_mentor_config(state, score, passed, next_action)
        system_prompt = mentor_cfg.get("mentor_system_prompt", "")

        messages = [
            {
                "role": "system",
                "content": (
                    f"{system_prompt}\n\n"
                    "You are now in a short text Q&A with the rep.\n"
                    "Answer their question in 2-4 sentences, referencing the specific call context above.\n"
                    "Be concrete and actionable.\n"
                    'Return ONLY valid JSON: {"answer": "your reply"}'
                ),
            },
            {
                "role": "user",
                "content": question,
            },
        ]

        try:
            out = await _call_llm(self.api_key, messages)
            answer = out.get("answer")
            if isinstance(answer, str) and answer.strip():
                return answer.strip()
        except Exception as e:
            logger.warning(f"Mentor chat failed: {e}")

        return (
            "Great question. Focus on tying your behaviors back to the stage objectives — "
            "one concrete change you can make next time is to slow down, listen a beat longer, "
            "and explicitly label what you heard before moving on."
        )

    def after_mentor(
        self,
        state: ArenaState,
        passed: bool,
        mentor_transcript_summary: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Decision logic after mentor: advance, retry, or graduate.

        Retries are unlimited — reps stay on a stage until they pass.
        There is no termination condition for too many attempts.
        """
        stage = state.current_stage
        attempt = state.current_stage_attempt

        if passed:
            stage_passed = dict(state.stage_passed)
            stage_passed[stage] = True
            stage_scores = dict(state.stage_scores)
            stage_scores.setdefault(stage, []).append(
                state.session_history[-1].get("grade") if state.session_history else {}
            )

            idx = STAGE_ORDER.index(CallStage(stage))

            # Last stage — graduate
            if idx >= len(STAGE_ORDER) - 1:
                return {
                    "action": "graduated",
                    "next_session": None,
                    "graduated": True,
                    "state_update": {
                        "status": "graduated",
                        "stage_passed": stage_passed,
                        "stage_scores": stage_scores,
                        "graduated_at": datetime.now(timezone.utc).isoformat(),
                    },
                }

            # Advance to next stage
            next_stage = STAGE_ORDER[idx + 1].value
            return {
                "action": "advance",
                "next_session": None,
                "graduated": False,
                "state_update": {
                    "current_stage": next_stage,
                    "current_stage_attempt": 1,
                    "stage_passed": stage_passed,
                    "stage_scores": stage_scores,
                },
            }

        # Failed — retry at same difficulty, no cap
        return {
            "action": "retry",
            "next_session": "generate",
            "graduated": False,
            "state_update": {"current_stage_attempt": attempt + 1},
        }

    def get_progress(self, state: ArenaState) -> Dict[str, Any]:
        """Return stage-by-stage progress for UI."""
        stages_out = []
        for s in STAGE_ORDER:
            sv = s.value
            passed = state.stage_passed.get(sv, False)
            scores = state.stage_scores.get(sv, [])
            best = max((x.get("score", 0) for x in scores if x), default=0)
            config = _stage_config(s)
            stages_out.append(
                {
                    "stage": sv,
                    "title": config["title"],
                    "status": (
                        "passed"
                        if passed
                        else ("current" if state.current_stage == sv else "locked")
                    ),
                    "best_score": best,
                    "attempts": len(scores),
                    "passed": passed,
                }
            )
        return {
            "stages": stages_out,
            "total_sessions": state.total_sessions,
            "graduated": state.status == "graduated",
            "current_stage": state.current_stage,
            "current_stage_attempt": state.current_stage_attempt,
            "prospect": state.prospect,
        }


def merge_arena_state_dict(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Backfill stage_passed / stage_scores keys when arena flow gains new stages."""
    out = dict(raw)
    sp = dict(out.get("stage_passed") or {})
    ss = dict(out.get("stage_scores") or {})
    for s in STAGE_ORDER:
        sv = s.value
        sp.setdefault(sv, False)
        ss.setdefault(sv, [])
    # Pre–5-stage graduates: treat capstone as satisfied so progress UI stays coherent.
    if out.get("status") == "graduated":
        for s in STAGE_ORDER:
            sp[s.value] = True
    out["stage_passed"] = sp
    out["stage_scores"] = ss
    return out
