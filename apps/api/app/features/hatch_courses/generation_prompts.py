"""Re-export — generation prompts live in ``app.prompts.hatch.generation``."""

from app.prompts.hatch.generation.render import (
    build_senior_rep_persona,
    custom_course_generation_rules,
    custom_course_llm_extra,
    dna_bundle_enhancement_extra,
    module_framework,
    new_hire_generation_rules,
    planner_system_prompt,
    post_read_check_prompt,
    pre_assessment_grounding_prompt,
    screen_system_prompt,
)

# Backward-compatible aliases
MODULE_FRAMEWORK = module_framework()
NEW_HIRE_GENERATION_RULES = new_hire_generation_rules()
CUSTOM_COURSE_GENERATION_RULES = custom_course_generation_rules()

__all__ = [
    "MODULE_FRAMEWORK",
    "NEW_HIRE_GENERATION_RULES",
    "CUSTOM_COURSE_GENERATION_RULES",
    "build_senior_rep_persona",
    "planner_system_prompt",
    "screen_system_prompt",
    "dna_bundle_enhancement_extra",
    "custom_course_llm_extra",
    "module_framework",
    "new_hire_generation_rules",
    "custom_course_generation_rules",
    "pre_assessment_grounding_prompt",
    "post_read_check_prompt",
]
