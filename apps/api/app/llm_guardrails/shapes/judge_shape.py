"""3-metric LLM-as-a-Judge verdict: faithfulness, context recall, answer relevance."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class ClaimCheck(BaseModel):
    """One factual statement pulled from the generated draft."""

    model_config = ConfigDict(extra="forbid")

    statement: str = Field(description="A single factual claim copied or paraphrased from GENERATED.")
    entailed_by_source: bool = Field(
        description="True only if retrieved Company DNA / source chunks directly support this claim."
    )


class FactJudgeScore(BaseModel):
    """Structured 3-metric evaluation. Faithfulness is also derived from `claims` in code."""

    model_config = ConfigDict(extra="forbid")

    claims: list[ClaimCheck] = Field(
        description="Every factual statement in GENERATED. Empty if the draft has no checkable facts."
    )
    faithfulness: float = Field(
        description="0-1. Share of claims directly entailed by retrieved DNA. 1.0 if there are no factual claims."
    )
    context_recall: float = Field(
        description="0-1. Did GENERATED use the necessary source facts (products, ICP, numbers, objections) instead of ignoring them?"
    )
    answer_relevance: float = Field(
        description="0-1. Does GENERATED address the target skill gap / course objective without off-topic filler?"
    )
    unused_context: list[str] = Field(
        description="Necessary DNA facts the draft ignored. Empty if recall is high."
    )
    off_topic: list[str] = Field(
        description="Bits of GENERATED that do not serve the target objective. Empty if relevant."
    )
    reason: str = Field(description="One or two sentences covering all three scores.")
