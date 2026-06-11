"""
Stdio MCP-compatible server — one process per connector family.

  python -m salesnest_mcp --server google_drive
"""

import argparse
import asyncio
import sys

from salesnest_mcp.protocol import parse_request, rpc_error, rpc_response
from salesnest_mcp.servers import google_drive as gdrive_server


async def handle_message(msg: dict) -> str:
    req_id = msg.get("id")
    method = msg.get("method", "")

    if method == "initialize":
        return rpc_response(
            req_id,
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": gdrive_server.SERVER_INFO,
            },
        )

    if method == "tools/list":
        return rpc_response(req_id, {"tools": gdrive_server.TOOLS})

    if method == "tools/call":
        params = msg.get("params") or {}
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            content = await gdrive_server.call_tool(name, arguments)
            return rpc_response(
                req_id,
                {"content": [{"type": "text", "text": str(content)}]},
            )
        except Exception as e:
            return rpc_error(req_id, -32000, str(e))

    return rpc_error(req_id, -32601, f"Method not found: {method}")


async def stdio_loop() -> None:
    loop = asyncio.get_event_loop()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line:
            break
        try:
            msg = parse_request(line)
            if not msg:
                continue
            out = await handle_message(msg)
            sys.stdout.write(out)
            sys.stdout.flush()
        except Exception as e:
            sys.stdout.write(rpc_error(None, -32700, str(e)))
            sys.stdout.flush()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--server", default="google_drive")
    args = parser.parse_args()
    if args.server != "google_drive":
        print(f"Unsupported server: {args.server}", file=sys.stderr)
        sys.exit(1)
    asyncio.run(stdio_loop())


if __name__ == "__main__":
    main()
