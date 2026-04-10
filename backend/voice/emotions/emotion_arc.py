"""Realistic ceilings: suspicion drops as the call continues if they are still engaged."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class EmotionArcPoint:
    elapsed_seconds: float
    max_suspicion: float
    max_irritation: float
    warmth_floor: float


REALISTIC_EMOTION_ARC: tuple[EmotionArcPoint, ...] = (
    EmotionArcPoint(0, 0.85, 0.30, 0.05),
    EmotionArcPoint(30, 0.70, 0.25, 0.10),
    EmotionArcPoint(60, 0.50, 0.20, 0.20),
    EmotionArcPoint(90, 0.35, 0.15, 0.30),
    EmotionArcPoint(120, 0.20, 0.10, 0.45),
    EmotionArcPoint(180, 0.10, 0.08, 0.55),
    EmotionArcPoint(240, 0.05, 0.05, 0.65),
    EmotionArcPoint(300, 0.03, 0.03, 0.70),
)


def get_emotion_ceiling(elapsed_seconds: float) -> EmotionArcPoint:
    arc = REALISTIC_EMOTION_ARC
    if elapsed_seconds <= arc[0].elapsed_seconds:
        return arc[0]
    if elapsed_seconds >= arc[-1].elapsed_seconds:
        return arc[-1]
    for i in range(len(arc) - 1):
        a, b = arc[i], arc[i + 1]
        if a.elapsed_seconds <= elapsed_seconds < b.elapsed_seconds:
            span = b.elapsed_seconds - a.elapsed_seconds
            t = (elapsed_seconds - a.elapsed_seconds) / span if span > 0 else 0.0
            return EmotionArcPoint(
                elapsed_seconds=elapsed_seconds,
                max_suspicion=a.max_suspicion + t * (b.max_suspicion - a.max_suspicion),
                max_irritation=a.max_irritation + t * (b.max_irritation - a.max_irritation),
                warmth_floor=a.warmth_floor + t * (b.warmth_floor - a.warmth_floor),
            )
    return arc[-1]
