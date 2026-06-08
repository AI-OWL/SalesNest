"""
Central prompt catalog — single registry for all Jinja and inline prompt paths.

Usage:
    from app.prompts.registry import get_template_path, PromptKey

    path = get_template_path(PromptKey.WORKSPACE_DRIVE_CHUNK)
    # render via app.prompts.builder
"""

from enum import Enum
from pathlib import Path

_PROMPTS_ROOT = Path(__file__).resolve().parent


class PromptKey(str, Enum):
    # Voice / training (existing templates/)
    BASE = "base"
    # Workspace / Flow B
    WORKSPACE_DRIVE_CHUNK = "workspace.drive_chunk"
    WORKSPACE_PATTERN_ANALYSIS = "workspace.pattern_analysis"
    # Company DNA (migrate inline strings here over time)
    COMPANY_DNA_ADMIN_BRIEF = "company_dna.admin_brief"
    HATCH_COURSE_PLANNER = "hatch.course_planner"


# Maps logical keys → paths under app/prompts/
PROMPT_CATALOG: dict[PromptKey, str] = {
    PromptKey.BASE: "templates/base.j2",
    PromptKey.WORKSPACE_DRIVE_CHUNK: "workspace/google_drive_chunk.j2",
    PromptKey.WORKSPACE_PATTERN_ANALYSIS: "workspace/pattern_analysis.j2",
    PromptKey.COMPANY_DNA_ADMIN_BRIEF: "workspace/company_dna_admin_brief_stub.j2",
    PromptKey.HATCH_COURSE_PLANNER: "workspace/hatch_course_planner_stub.j2",
}

# Legacy inline modules — document where prompts live until migrated
INLINE_PROMPT_MODULES = [
    "app.features.hatch_courses.generation_prompts",
    "app.features.intelligence.research.prompts",
    "app.features.hatch_ai.deep_enrichment",
    "app.features.company_dna.library_hatch_wizard",
    "app.features.company_dna.library_course_gen",
    "app.features.company_dna.admin_brief",
    "app.ai_orchestrator.hatch.company_dna.lesson_generator",
]


def get_template_path(key: PromptKey) -> Path:
    rel = PROMPT_CATALOG.get(key)
    if not rel:
        raise KeyError(f"No template registered for {key}")
    return _PROMPTS_ROOT / rel


def resolve_template(key: PromptKey) -> str:
    """Return relative path string for Jinja loader."""
    return PROMPT_CATALOG[key]


def render_workspace_prompt(name: str, variables: dict) -> str:
    """
    Render a workspace / Flow B Jinja template by short name.

    ``name`` matches the stem of files under ``app/prompts/workspace/``.
    """
    from jinja2 import Environment, FileSystemLoader, select_autoescape

    workspace_dir = _PROMPTS_ROOT / "workspace"
    env = Environment(
        loader=FileSystemLoader(str(workspace_dir)),
        autoescape=select_autoescape([]),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    template = env.get_template(f"{name}.j2")
    return template.render(**variables).strip()
