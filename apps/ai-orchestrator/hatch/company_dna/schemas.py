"""JSON shapes for Company Information Hatch screens (frontend-aligned)."""

from __future__ import annotations

from typing import List, TypedDict


class CompanyLessonColumn(TypedDict, total=False):
    heading: str
    introduceLabel: str
    introduceItems: List[str]
    explainLabel: str
    explainItems: List[str]
    focusLabel: str
    focusItems: List[str]
    body: str
    adminCustomizationArea: bool


class WhoWeArePayload(TypedDict, total=False):
    title: str
    lessonLabel: str
    columns: List[CompanyLessonColumn]
    adminCustomizationArea: bool


class ExamplesPayload(TypedDict, total=False):
    title: str
    lessonLabel: str
    goodExample: str
    goodWhy: str
    badExample: str
    badWhyItems: List[str]
    adminCustomizationArea: bool


class MissionValuesPayload(TypedDict, total=False):
    title: str
    lessonLabel: str
    sections: List[dict]
    adminCustomizationArea: bool
