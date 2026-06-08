"""Add apps/api to sys.path so MCP servers can import ``app.workspace``."""

import sys
from pathlib import Path

_API_ROOT = Path(__file__).resolve().parents[2] / "api"


def ensure_api_on_path() -> None:
    root = str(_API_ROOT)
    if _API_ROOT.is_dir() and root not in sys.path:
        sys.path.insert(0, root)
