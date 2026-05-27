"""SalesNest workplace MCP server entrypoint."""

from __future__ import annotations

from mcp.server.fastmcp import FastMCP

from mcp_server.tools import register_workplace_tools

mcp = FastMCP("salesnest-workplace")
register_workplace_tools(mcp)


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
