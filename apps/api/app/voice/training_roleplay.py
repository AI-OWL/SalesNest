"""Re-export — canonical prompts live in ``app.prompts.voice.training_role_lock``."""

from app.prompts.voice.training_role_lock import (
    TRAINING_PROSPECT_ROLE_LOCK,
    client_description_context,
)

__all__ = ["TRAINING_PROSPECT_ROLE_LOCK", "client_description_context"]
