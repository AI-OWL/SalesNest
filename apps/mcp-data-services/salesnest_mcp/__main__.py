"""
Stdio MCP-compatible server — one process per connector family.

  python -m salesnest_mcp --server google_gmail
"""

import argparse
import asyncio
import sys

from salesnest_mcp.protocol import parse_request, rpc_error, rpc_response
from salesnest_mcp.servers import (
    followupboss,
    google_calendar,
    google_chat,
    google_drive,
    google_gmail,
    hubspot,
    microsoft_teams,
    outlook,
    salesforce,
    slack,
)

_SERVERS = {
    "google_drive": google_drive,
    "google_gmail": google_gmail,
    "google_calendar": google_calendar,
    "google_chat": google_chat,
    "slack": slack,
    "outlook": outlook,
    "microsoft_teams": microsoft_teams,
    "hubspot": hubspot,
    "salesforce": salesforce,
    "followupboss": followupboss,
}


async def handle_message(server_mod, msg: dict) -> str:
    req_id = msg.get("id")
    method = msg.get("method", "")

    if method == "initialize":
        return rpc_response(
            req_id,
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": server_mod.SERVER_INFO,
            },
        )

    if method == "tools/list":
        return rpc_response(req_id, {"tools": server_mod.TOOLS})

    if method == "tools/call":
        params = msg.get("params") or {}
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            content = await server_mod.call_tool(name, arguments)
            return rpc_response(
                req_id,
                {"content": [{"type": "text", "text": str(content)}]},
            )
        except Exception as e:
            return rpc_error(req_id, -32000, str(e))

    return rpc_error(req_id, -32601, f"Method not found: {method}")


async def stdio_loop(server_mod) -> None:
    loop = asyncio.get_event_loop()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line:
            break
        try:
            msg = parse_request(line)
            if not msg:
                continue
            out = await handle_message(server_mod, msg)
            sys.stdout.write(out)
            sys.stdout.flush()
        except Exception as e:
            sys.stdout.write(rpc_error(None, -32700, str(e)))
            sys.stdout.flush()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--server", default="google_drive")
    args = parser.parse_args()
    server_mod = _SERVERS.get(args.server)
    if not server_mod:
        print(
            f"Unsupported server: {args.server}. Choose from: {', '.join(_SERVERS)}",
            file=sys.stderr,
        )
        sys.exit(1)
    asyncio.run(stdio_loop(server_mod))


if __name__ == "__main__":
    main()
