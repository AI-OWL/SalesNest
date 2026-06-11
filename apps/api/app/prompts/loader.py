"""
Universal prompt loader — single entry point for Jinja and plain-text prompts.

All prompt files live under ``app/prompts/``. Other packages (e.g. ai-orchestrator
``hatch/``) resolve this root via monorepo path discovery so developers tune one tree.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

_PROMPTS_ROOT = Path(__file__).resolve().parent


def prompts_root() -> Path:
    """Canonical prompts directory (``apps/api/app/prompts``)."""
    return _PROMPTS_ROOT


def resolve_prompts_root_from_anywhere() -> Path:
    """
    Find ``api/app/prompts`` when called from ai-orchestrator or other sibling apps.
    """
    candidate = _PROMPTS_ROOT
    if (candidate / "registry.py").is_file():
        return candidate
    here = Path(__file__).resolve()
    for parent in here.parents:
        probe = parent / "api" / "app" / "prompts"
        if (probe / "registry.py").is_file():
            return probe
    return _PROMPTS_ROOT


@lru_cache(maxsize=1)
def _jinja_env() -> Environment:
    root = str(_PROMPTS_ROOT)
    return Environment(
        loader=FileSystemLoader(root),
        autoescape=select_autoescape([]),
        trim_blocks=True,
        lstrip_blocks=True,
    )


def load_text(relative_path: str) -> str:
    """Load a plain-text or Jinja file as raw string (no render)."""
    path = _PROMPTS_ROOT / relative_path
    return path.read_text(encoding="utf-8").strip()


def render_prompt(relative_path: str, variables: dict[str, Any] | None = None) -> str:
    """Render a Jinja template under ``app/prompts/``."""
    env = _jinja_env()
    return env.get_template(relative_path).render(**(variables or {})).strip()
