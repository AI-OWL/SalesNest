"""
Convenience CLI entrypoint (matches LiveKit docs: `python agent.py console`).

Examples:
  uv run agent.py console
  python agent.py console --list-devices
  python agent.py dev
"""

from livekit.agents import cli

from salesnest_agent.main import server

if __name__ == "__main__":
    cli.run_app(server)
