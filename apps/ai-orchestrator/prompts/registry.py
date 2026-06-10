"""Re-export — workspace templates live in ``apps/api/app/prompts/workspace/``."""

from __future__ import annotations

from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape


def _workspace_dir() -> Path:
    try:
        from app.prompts.loader import resolve_prompts_root_from_anywhere

        return resolve_prompts_root_from_anywhere() / "workspace"
    except ImportError:
        # Standalone ai-orchestrator dev: sibling api tree
        here = Path(__file__).resolve()
        for parent in here.parents:
            probe = parent / "api" / "app" / "prompts" / "workspace"
            if probe.is_dir():
                return probe
        return here.parent / "workspace"


def render_workspace_prompt(name: str, variables: dict) -> str:
    env = Environment(
        loader=FileSystemLoader(str(_workspace_dir())),
        autoescape=select_autoescape([]),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    return env.get_template(f"{name}.j2").render(**variables).strip()
