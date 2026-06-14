from typing import Any, Dict, List

from salesnest_mcp.servers._helpers import call_list_tool, make_list_tool, make_server_info

_PROVIDER = "microsoft_teams"
_DISPLAY = "Microsoft Teams"

SERVER_INFO = make_server_info(_PROVIDER, _DISPLAY)
TOOLS = make_list_tool(_PROVIDER, _DISPLAY)


async def call_tool(name: str, arguments: Dict[str, Any]) -> List[Dict[str, Any]]:
    return await call_list_tool(_PROVIDER, name, arguments)
