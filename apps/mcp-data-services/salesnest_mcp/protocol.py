"""Minimal JSON-RPC 2.0 helpers for MCP-style stdio servers."""

import json
from typing import Any, Dict, Optional


def rpc_response(req_id: Any, result: Any) -> str:
    return json.dumps({"jsonrpc": "2.0", "id": req_id, "result": result}) + "\n"


def rpc_error(req_id: Any, code: int, message: str) -> str:
    return json.dumps(
        {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}
    ) + "\n"


def parse_request(line: str) -> Optional[Dict[str, Any]]:
    line = line.strip()
    if not line:
        return None
    return json.loads(line)
