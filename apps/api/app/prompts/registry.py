"""
Central prompt catalog — single registry for all Jinja and inline prompt paths.

Developers tune prompts under ``apps/api/app/prompts/``. Use ``PromptKey`` for
registered templates or ``render_prompt()`` / ``load_text()`` from ``loader.py``.
"""

from enum import Enum
from pathlib import Path

_PROMPTS_ROOT = Path(__file__).resolve().parent


class PromptKey(str, Enum):
    # Voice / training
    BASE = "base"
    VOICE_TRAINING_ROLE_LOCK = "voice.training_role_lock"
    VOICE_TRAINING_FRAME = "voice.training_frame"
    VOICE_CLIENT_DESCRIPTION = "voice.client_description_context"
    VOICE_PROSPECT_BACKSTORY = "voice.prospect_backstory"
    VOICE_COMPOSE = "voice.compose"

    # Hatch learning / certification / generation / arena / lessons
    HATCH_CURRICULUM_DIGEST = "hatch.hatch_curriculum_digest"
    HATCH_MODULE_ASSESSMENT_CERT = "hatch.module_assessment_certification"
    HATCH_CALL_PERSONA = "hatch.hatch_call_persona"
    HATCH_GEN_MODULE_FRAMEWORK = "hatch.generation.module_framework"
    HATCH_GEN_PLANNER = "hatch.generation.planner_system"
    HATCH_GEN_SCREEN = "hatch.generation.screen_system"
    HATCH_GEN_PRE_ASSESSMENT_GROUNDING = "hatch.generation.pre_assessment_grounding"
    HATCH_ARENA_PROSPECT = "hatch.arena.generate_prospect"
    HATCH_ARENA_SESSION = "hatch.arena.generate_session"
    HATCH_ARENA_GRADE = "hatch.arena.grade_call"
    HATCH_ARENA_MENTOR = "hatch.arena.mentor_system"
    HATCH_TUTOR_PERSONA = "hatch.tutor.senior_trainer_persona"
    HATCH_TUTOR_TEACHER_MOVES = "hatch.tutor.teacher_moves"
    HATCH_TUTOR_VOICE_RULES = "hatch.tutor.voice_rules"
    HATCH_TUTOR_CHAT_SYSTEM = "hatch.tutor.chat_system"
    HATCH_TUTOR_CHAT_GENERATION = "hatch.tutor.chat_generation"
    HATCH_TUTOR_QUIZ_EXPLAIN = "hatch.tutor.quiz_explain"
    HATCH_TUTOR_PRACTICE_REACT = "hatch.tutor.practice_react"
    HATCH_LESSON_COMPANY_DNA = "hatch.lessons.company_dna_writer"
    HATCH_LESSON_ICP = "hatch.lessons.icp_writer"
    HATCH_LESSON_ROLE_IMPACT = "hatch.lessons.role_impact_writer"
    HATCH_LESSON_PITCH = "hatch.lessons.pitch_writer"
    HATCH_LESSON_DYNAMIC_QUIZ = "hatch.lessons.dynamic_quiz_writer"

    # Workspace / Flow B
    WORKSPACE_DRIVE_CHUNK = "workspace.drive_chunk"
    WORKSPACE_EVALUATOR_CRITIC = "workspace.evaluator_critic"
    WORKSPACE_COURSE_DESIGNER = "workspace.course_designer"
    WORKSPACE_PATTERN_ANALYSIS = "workspace.pattern_analysis"

    # Company Information stubs (migrate inline strings over time)
    COMPANY_DNA_ADMIN_BRIEF = "company_dna.admin_brief"
    HATCH_COURSE_PLANNER = "hatch.course_planner"

    # Coach / debrief (loader; source of truth is hatch/tutor/)
    COACH_VOICE_RULES = "coach.coach_voice"

    # Intelligence / research
    INTELLIGENCE_RESEARCH = "intelligence.research"


PROMPT_CATALOG: dict[PromptKey, str] = {
    PromptKey.BASE: "templates/base.j2",
    PromptKey.VOICE_TRAINING_ROLE_LOCK: "voice/training_role_lock.j2",
    PromptKey.VOICE_TRAINING_FRAME: "voice/training_frame.j2",
    PromptKey.VOICE_CLIENT_DESCRIPTION: "voice/client_description_context.j2",
    PromptKey.VOICE_PROSPECT_BACKSTORY: "voice/prospect_backstory.j2",
    PromptKey.VOICE_COMPOSE: "voice/compose.py",
    PromptKey.HATCH_CURRICULUM_DIGEST: "hatch/hatch_curriculum_digest.j2",
    PromptKey.HATCH_MODULE_ASSESSMENT_CERT: "hatch/module_assessment_certification.j2",
    PromptKey.HATCH_CALL_PERSONA: "hatch/hatch_call_persona.j2",
    PromptKey.HATCH_GEN_MODULE_FRAMEWORK: "hatch/generation/module_framework.j2",
    PromptKey.HATCH_GEN_PLANNER: "hatch/generation/planner_system.j2",
    PromptKey.HATCH_GEN_SCREEN: "hatch/generation/screen_system.j2",
    PromptKey.HATCH_GEN_PRE_ASSESSMENT_GROUNDING: "hatch/generation/pre_assessment_grounding.j2",
    PromptKey.HATCH_ARENA_PROSPECT: "hatch/arena/generate_prospect.j2",
    PromptKey.HATCH_ARENA_SESSION: "hatch/arena/generate_session.j2",
    PromptKey.HATCH_ARENA_GRADE: "hatch/arena/grade_call.j2",
    PromptKey.HATCH_ARENA_MENTOR: "hatch/arena/mentor_system.j2",
    PromptKey.HATCH_TUTOR_PERSONA: "hatch/tutor/senior_trainer_persona.j2",
    PromptKey.HATCH_TUTOR_TEACHER_MOVES: "hatch/tutor/teacher_moves.j2",
    PromptKey.HATCH_TUTOR_VOICE_RULES: "hatch/tutor/voice_rules.j2",
    PromptKey.HATCH_TUTOR_CHAT_SYSTEM: "hatch/tutor/chat_system.j2",
    PromptKey.HATCH_TUTOR_CHAT_GENERATION: "hatch/tutor/chat_generation.j2",
    PromptKey.HATCH_TUTOR_QUIZ_EXPLAIN: "hatch/tutor/quiz_explain.j2",
    PromptKey.HATCH_TUTOR_PRACTICE_REACT: "hatch/tutor/practice_react.j2",
    PromptKey.HATCH_LESSON_COMPANY_DNA: "hatch/lessons/company_dna_writer.j2",
    PromptKey.HATCH_LESSON_ICP: "hatch/lessons/icp_writer.j2",
    PromptKey.HATCH_LESSON_ROLE_IMPACT: "hatch/lessons/role_impact_writer.j2",
    PromptKey.HATCH_LESSON_PITCH: "hatch/lessons/pitch_writer.j2",
    PromptKey.HATCH_LESSON_DYNAMIC_QUIZ: "hatch/lessons/dynamic_quiz_writer.j2",
    PromptKey.WORKSPACE_DRIVE_CHUNK: "workspace/google_drive_chunk.j2",
    PromptKey.WORKSPACE_EVALUATOR_CRITIC: "workspace/evaluator_critic.j2",
    PromptKey.WORKSPACE_COURSE_DESIGNER: "workspace/course_designer.j2",
    PromptKey.WORKSPACE_PATTERN_ANALYSIS: "workspace/pattern_analysis.j2",
    PromptKey.COMPANY_DNA_ADMIN_BRIEF: "workspace/company_dna_admin_brief_stub.j2",
    PromptKey.HATCH_COURSE_PLANNER: "workspace/hatch_course_planner_stub.j2",
    PromptKey.COACH_VOICE_RULES: "coach/coach_voice.py",
    PromptKey.INTELLIGENCE_RESEARCH: "intelligence/research.py",
}

# Remaining inline modules — migrate into app/prompts/ over time
INLINE_PROMPT_MODULES = [
    "app.features.hatch_ai.deep_enrichment",
    "app.features.company_dna.library_hatch_wizard",
    "app.features.company_dna.library_course_gen",
    "app.features.company_dna.admin_brief",
    "app.voice.persona.prompt_builder",
    "app.ai.prompt_generator",
    "app.features.feedback.services.report_card_generator",
    "app.features.hatch_ai.module_practice",
    "app.features.analytics.training_insight_ai",
    "app.features.hatch_admin.ai_company_analyzer",
    "app.features.hatch_admin.ai_insights",
]


def get_template_path(key: PromptKey) -> Path:
    rel = PROMPT_CATALOG.get(key)
    if not rel:
        raise KeyError(f"No template registered for {key}")
    return _PROMPTS_ROOT / rel


def resolve_template(key: PromptKey) -> str:
    return PROMPT_CATALOG[key]


def render_workspace_prompt(name: str, variables: dict) -> str:
    from .loader import render_prompt

    return render_prompt(f"workspace/{name}.j2", variables)
