from datetime import date, datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.features.analytics_v2.member_profile import average_skills, plain_summary, score_delta
from app.features.analytics_v2.routes import get_member_profile
from app.features.analytics_v2.schemas import ProfileMetricOut, ProfileSessionOut


def _s(score, **skills):
    return ProfileSessionOut(
        id=uuid4(),
        kind="roleplay",
        title="t",
        at=datetime.now(timezone.utc),
        score=score,
        metrics=[ProfileMetricOut(label=k, score=v) for k, v in skills.items()],
    )


def test_skills_and_delta():
    now, before = [_s(70, Closing=60, Discovery=80), _s(80, Closing=70)], [_s(60, Closing=50)]
    closing, discovery = average_skills(now, before)
    assert (closing.label, closing.score, closing.samples, closing.delta) == ("Closing", 65, 2, 15)
    assert discovery.delta is None
    assert score_delta(now, before) == 15 and score_delta(now, []) is None


def test_plain_summary_keeps_opening_section():
    assert plain_summary("## Call Overview\nWent **well**.\n\n## Next\n1. x") == "Went well."


class _NoRows:
    def query(self, *_):
        return self

    filter = query

    def first(self):
        return None


def test_profile_outside_org_is_not_found():
    auth = SimpleNamespace(org_id=uuid4(), user_id=uuid4(), role="admin")
    with pytest.raises(HTTPException) as err:
        get_member_profile(uuid4(), date(2026, 12, 1), date(2026, 12, 30), None, auth, _NoRows())
    assert err.value.status_code == 404
