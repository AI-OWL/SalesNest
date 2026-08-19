"""Structured parts we require on every buyer voice prompt.

The prompt itself is usually composed in code (not LLM JSON). This model is
used when we *do* ask an LLM for a persona brief, and as a typed bag for repair.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class VoicePromptParts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    objection_triggers: list[str] = Field(
        description="Concrete buyer objections this persona will raise."
    )
    scenario_goals: list[str] = Field(
        description="What the sales rep is trying to achieve on this call."
    )
