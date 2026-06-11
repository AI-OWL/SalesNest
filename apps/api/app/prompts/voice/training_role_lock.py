"""Sales training role lock — AI voice bot is ALWAYS the prospect/customer, never the rep."""

from __future__ import annotations

from app.prompts.loader import render_prompt

# Appended last in compat_router so it wins over playbooks / emotion arcs / digest.
TRAINING_PROSPECT_ROLE_LOCK = render_prompt("voice/training_role_lock.j2")


def client_description_context(client_description: str) -> str:
    """
    Optional "describe your client" text — scenario context only; does not change who you are.
    Placed after the role lock block.
    """
    d = client_description.strip()
    if not d:
        return ""
    return render_prompt(
        "voice/client_description_context.j2",
        {"client_description": d},
    )
