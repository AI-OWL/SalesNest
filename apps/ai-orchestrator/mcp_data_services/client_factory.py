"""
Handles instantiation of MCP ClientSessions over stdio to data-service servers.

For local dev, start a server with::

    cd apps/mcp-data-services && python -m salesnest_mcp --server google_drive
"""

from __future__ import annotations

import logging
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional

from app.core.config import settings

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_MCP_APP_ROOT = _REPO_ROOT / "apps" / "mcp-data-services"


def mcp_server_command(server_id: str) -> list[str]:
    """Build the subprocess argv to launch an MCP stdio server."""
    return [
        sys.executable,
        "-m",
        "salesnest_mcp",
        "--server",
        server_id,
    ]


def spawn_mcp_server_process(
    server_id: str,
    *,
    env: Optional[dict[str, str]] = None,
) -> subprocess.Popen:
    """
    Spawn an MCP data-service server as a child process.

    The caller is responsible for managing the process lifecycle.
    """
    merged_env = {**os.environ, **(env or {})}
    cwd = str(_MCP_APP_ROOT)
    cmd = mcp_server_command(server_id)
    logger.info("Spawning MCP server %s: %s", server_id, " ".join(cmd))
    return subprocess.Popen(
        cmd,
        cwd=cwd,
        env=merged_env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )


def google_drive_mcp_enabled() -> bool:
    """Whether the Google Drive MCP server is enabled for this deployment."""
    return bool(settings.MCP_GOOGLE_DRIVE_ENABLED)
