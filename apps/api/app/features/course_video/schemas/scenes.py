"""
Scene script contracts — what the LLM emits and Remotion consumes.

Design rule: never ask the LLM for pixels or free-form "video scripts".
Ask for typed JSON that React scene components render deterministically.
Studio professor layout: stylized instructor (left) + digital glass board (right).
"""

from __future__ import annotations

from enum import Enum
from typing import Annotated, Any, Literal, Optional, Union

from pydantic import BaseModel, Field, field_validator, model_validator


class SceneType(str, Enum):
    TITLE = "title"
    BULLETS = "bullets"
    DIAGRAM = "diagram"
    QUOTE = "quote"
    COMPARISON = "comparison"
    KEY_STAT = "key_stat"
    RECAP = "recap"
    ROLE_PLAY = "role_play"
    GLIMPSE = "glimpse"


class LessonPhase(str, Enum):
    HOOK = "hook"
    MODEL = "model"
    DEEP_DIVE = "deep_dive"
    APPLICATION = "application"
    SYNTHESIS = "synthesis"


class VisualTitle(BaseModel):
    kind: Literal["title"] = "title"
    headline: str = Field(..., min_length=1, max_length=120)
    subhead: Optional[str] = Field(None, max_length=200)
    badge: Optional[str] = Field(None, max_length=40)


class VisualBullets(BaseModel):
    kind: Literal["bullets"] = "bullets"
    headline: str = Field(..., min_length=1, max_length=120)
    bullets: list[str] = Field(..., min_length=2, max_length=6)


class DiagramNode(BaseModel):
    id: str
    label: str = Field(..., max_length=80)


class DiagramEdge(BaseModel):
    from_id: str = Field(..., alias="from")
    to_id: str = Field(..., alias="to")
    label: Optional[str] = Field(None, max_length=40)

    model_config = {"populate_by_name": True}


class VisualDiagram(BaseModel):
    kind: Literal["diagram"] = "diagram"
    headline: str = Field(..., min_length=1, max_length=120)
    nodes: list[DiagramNode] = Field(..., min_length=2, max_length=8)
    edges: list[DiagramEdge] = Field(default_factory=list)


class VisualQuote(BaseModel):
    kind: Literal["quote"] = "quote"
    quote: str = Field(..., min_length=1, max_length=280)
    attribution: Optional[str] = Field(None, max_length=80)


class VisualComparison(BaseModel):
    kind: Literal["comparison"] = "comparison"
    headline: str = Field(..., min_length=1, max_length=120)
    left_label: str = Field(..., max_length=40)
    right_label: str = Field(..., max_length=40)
    left_points: list[str] = Field(..., min_length=1, max_length=4)
    right_points: list[str] = Field(..., min_length=1, max_length=4)


class VisualKeyStat(BaseModel):
    kind: Literal["key_stat"] = "key_stat"
    stat: str = Field(..., max_length=40)
    label: str = Field(..., max_length=120)
    context: Optional[str] = Field(None, max_length=200)


class VisualRecap(BaseModel):
    kind: Literal["recap"] = "recap"
    headline: str = Field(default="Key takeaways", max_length=80)
    takeaways: list[str] = Field(..., min_length=2, max_length=5)


class RolePlayCharacter(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    role: Literal["rep", "buyer", "manager", "mentor", "peer"] = "rep"
    line: str = Field(..., min_length=1, max_length=220)


class VisualRolePlay(BaseModel):
    """Board dialogue example — dramatizes a teaching beat on the glass board."""

    kind: Literal["role_play"] = "role_play"
    setting: str = Field(..., min_length=1, max_length=80)
    beat: Optional[str] = Field(
        None,
        max_length=120,
        description="One-line lesson label shown under the scene",
    )
    left: RolePlayCharacter
    right: RolePlayCharacter


class VisualGlimpse(BaseModel):
    """Insight callout on the glass board (aha moment)."""

    kind: Literal["glimpse"] = "glimpse"
    headline: str = Field(..., min_length=1, max_length=100)
    character_name: str = Field(..., min_length=1, max_length=40)
    character_role: Literal["rep", "buyer", "manager", "mentor", "peer"] = "rep"
    thought: str = Field(..., min_length=1, max_length=200)
    action: Optional[str] = Field(None, max_length=140)


SceneVisual = Annotated[
    Union[
        VisualTitle,
        VisualBullets,
        VisualDiagram,
        VisualQuote,
        VisualComparison,
        VisualKeyStat,
        VisualRecap,
        VisualRolePlay,
        VisualGlimpse,
    ],
    Field(discriminator="kind"),
]


class WordTimestamp(BaseModel):
    word: str
    start: float
    end: float


class VideoScene(BaseModel):
    """One deterministic beat of the studio lecture video."""

    id: str = Field(..., description="Stable id, e.g. scene_01")
    type: SceneType
    narration: str = Field(..., min_length=8, max_length=600)
    duration_hint_seconds: float = Field(default=8.0, ge=3.0, le=45.0)
    visuals: SceneVisual
    phase: Optional[LessonPhase] = Field(
        None,
        description="Lesson arc: hook | model | deep_dive | application | synthesis",
    )
    # Filled by later pipeline steps (not from LLM)
    audio_path: Optional[str] = None
    audio_duration_seconds: Optional[float] = None
    words: list[WordTimestamp] = Field(default_factory=list)

    @field_validator("narration")
    @classmethod
    def strip_narration(cls, v: str) -> str:
        return " ".join(v.split())

    @model_validator(mode="after")
    def type_matches_visual_kind(self) -> "VideoScene":
        kind = getattr(self.visuals, "kind", None)
        expected = self.type.value if isinstance(self.type, SceneType) else str(self.type)
        if kind and kind != expected:
            raise ValueError(f"visuals.kind {kind!r} must equal type {expected!r}")
        return self


class VideoScript(BaseModel):
    """Full lesson video plan — LLM output + pipeline enrichment."""

    version: Literal["1"] = "1"
    module_id: str
    module_title: str
    course_title: Optional[str] = None
    brand_accent: str = Field(default="#22D3EE", description="Cyan accent for glass board")
    scenes: list[VideoScene] = Field(..., min_length=3, max_length=28)

    def scene_by_id(self, scene_id: str) -> Optional[VideoScene]:
        for s in self.scenes:
            if s.id == scene_id:
                return s
        return None

    def to_remotion_props(self) -> dict[str, Any]:
        """Props blob Remotion Root / Composition reads."""
        return self.model_dump(mode="json", by_alias=True)
