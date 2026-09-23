"""Shared {{variable}} template rendering for ops email templates."""

from __future__ import annotations

import re
from typing import Mapping

_VARIABLE_PATTERN = re.compile(r"\{\{\s*([\w.]+)\s*\}\}")


def render_template(template: str, variables: Mapping[str, str]) -> str:
    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        return variables.get(name, match.group(0))

    return _VARIABLE_PATTERN.sub(replace, template)
