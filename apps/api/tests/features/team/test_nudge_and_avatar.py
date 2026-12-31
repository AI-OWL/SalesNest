from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.features.client_compat.notification_feed import INBOX_KEY, notification_visible_for_role
from app.features.settings.team_routes import safe_avatar_url
from app.features.team.nudge import nudge_rep


class _Db:
    def __init__(self, row):
        self.row = row

    def query(self, *_):
        return self

    filter = with_for_update = query

    def first(self):
        return self.row


def test_nudge_reaches_rep_inbox_once_per_day():
    rep = SimpleNamespace(onboarding_data={"job_title": "BDC"})
    sent, at = nudge_rep(_Db(rep), uuid4(), uuid4(), "Dana")
    assert sent and nudge_rep(_Db(rep), uuid4(), uuid4(), "Dana") == (False, at)
    (item,) = rep.onboarding_data[INBOX_KEY]["pushed_items"]
    assert "Dana" in item["title"] and rep.onboarding_data["job_title"] == "BDC"
    assert notification_visible_for_role(item["type"], "salesrep")
    with pytest.raises(LookupError):
        nudge_rep(_Db(None), uuid4(), uuid4(), "Dana")


def test_avatar_url_must_be_https():
    assert safe_avatar_url(" https://x.test/a.png ") == "https://x.test/a.png"
    assert safe_avatar_url("javascript:alert(1)") is None
    assert safe_avatar_url(None) is None
