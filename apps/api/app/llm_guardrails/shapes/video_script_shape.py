"""Simplified scene list we ask the LLM for.

The full Remotion VideoScript has unions the OpenAI strict schema cannot express.
We validate this small shape, then map it into VideoScript.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class LlmVideoSceneShape(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(description="Stable id such as scene_01.")
    type: str = Field(
        description="One of: title, bullets, diagram, quote, comparison, key_stat, recap."
    )
    narration: str = Field(description="Spoken lecture line for this scene.")
    headline: str = Field(description="Short on-screen headline.")
    bullets: list[str] = Field(description="On-screen bullets; empty list if none.")


class LlmVideoScriptShape(BaseModel):
    model_config = ConfigDict(extra="forbid")

    module_title: str = Field(description="Lesson title shown on the first scene.")
    scenes: list[LlmVideoSceneShape] = Field(description="Ordered lecture scenes.")
