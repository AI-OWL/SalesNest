"""CSV export of whichever tab is open, built from the same responses the UI reads."""

from __future__ import annotations

import csv
import io
from typing import Any, Iterator

from pydantic import BaseModel

from . import service

MAX_EXPORT_CALLS = 5000


def cell(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, str) and value.lstrip()[:1] in ("=", "+", "-", "@"):
        return "'" + value  # keep spreadsheets from running it as a formula
    if isinstance(value, str) and value[:1] in ("\t", "\r"):
        return "'" + value
    return value


def _flat(row: BaseModel) -> dict:
    return {k: v for k, v in row.model_dump(mode="json").items() if not isinstance(v, (list, dict))}


def _table(rows: list[dict], model: type[BaseModel] | None = None) -> list[list]:
    if rows:
        cols = list(rows[0])
    elif model:
        cols = [*model.model_fields, *model.model_computed_fields]
    else:
        return []
    return [cols, *([r.get(c) for c in cols] for r in rows)]


def _section(title: str, rows: list[dict]) -> list[list]:
    return [[title], *_table(rows), []] if rows else []


def rows_for(auth, f, tab: str, group_by=None) -> list[list]:
    from . import schemas as s

    if tab == "teams":
        data = service.teams(auth, f, group_by)
        return _table([_flat(r) for r in data.rows]) or [["name", "active_reps"]]
    if tab == "reps":
        data = service.reps(auth, f)
        return _table([_flat(r) for r in data.reps], s.RepRowOut)
    if tab == "revenue-activation":
        data = service.revenue(auth, f)
        kpis = [{"kpi": k, **_flat(v)} for k, v in data.kpis]
        timeline = [
            {**_flat(t), "events": "; ".join(e.description for e in t.event_annotations)}
            for t in data.timeline
        ]
        return [
            *_section("KPIs", kpis),
            *_section("Timeline", timeline),
            *_section("Conversion funnel", [_flat(x) for x in data.conversion_funnel]),
            *_section("Cohorts", [_flat(x) for x in data.cohort_scatter]),
        ]
    if tab == "real-calls":
        data = service.calls(auth, f, 1, MAX_EXPORT_CALLS)
        return [
            *_section("Channel volume", [_flat(x) for x in data.channel_volume]),
            *_section("Objections", [_flat(x) for x in data.top_objections]),
            ["Flagged calls"],
            *_table([_flat(x) for x in data.flagged_feed.items], s.FlaggedCallOut),
        ]
    data = service.courses(auth, f)
    steps = [{"course": h.title, **_flat(x)} for h in data.hatch_funnel for x in h.steps]
    return [
        *_table([_flat(r) for r in data.courses], s.CourseRowOut),
        [],
        *_section("Module funnel", steps),
    ]


def stream(rows: list[list]) -> Iterator[str]:
    buf = io.StringIO()
    writer = csv.writer(buf)
    yield "\ufeff"  # lets Excel read UTF-8 names
    for row in rows:
        writer.writerow([cell(v) for v in row])
        yield buf.getvalue()
        buf.seek(0)
        buf.truncate()
