"""Fire, Clutch, Learned, and Save toggle safely: a double click or a stale screen never errors."""

from __future__ import annotations

from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.features.deal_feed.errors import DealFeedError
from app.features.deal_feed.service import DealFeedService


def _service(existing):
    post = SimpleNamespace(
        id=uuid4(), author_id=uuid4(), dealership_id=uuid4(), safety_status="approved"
    )
    log: list[str] = []
    service = object.__new__(DealFeedService)
    service.repo = SimpleNamespace(
        find_reaction=lambda *_: existing,
        insert_reaction=lambda **_: log.append("insert"),
        delete_reaction=lambda _row: log.append("delete"),
        commit=lambda: log.append("commit"),
    )
    service.scope_for = lambda _auth: SimpleNamespace()
    service._assert_can_view_post = lambda *_: post
    service._present_drop = lambda _post, _auth: "drop"
    service._maybe_milestones = lambda _post: None
    service._maybe_streak = lambda *_: None
    return service, post, log


def test_marking_twice_returns_the_drop_without_a_second_insert():
    service, _post, log = _service(existing=object())
    auth = SimpleNamespace(user_id=uuid4())
    assert service.add_reaction(auth, uuid4(), "fire") == "drop"
    assert log == []


def test_removing_a_mark_that_is_gone_returns_the_drop():
    service, _post, log = _service(existing=None)
    auth = SimpleNamespace(user_id=uuid4())
    assert service.remove_reaction(auth, uuid4(), "learned") == "drop"
    assert log == []


def test_first_mark_is_saved():
    service, _post, log = _service(existing=None)
    auth = SimpleNamespace(user_id=uuid4())
    assert service.add_reaction(auth, uuid4(), "clutch") == "drop"
    assert log == ["insert", "commit"]


def test_own_drop_still_cannot_be_marked():
    service, post, _log = _service(existing=None)
    with pytest.raises(DealFeedError):
        service.add_reaction(SimpleNamespace(user_id=post.author_id), uuid4(), "fire")
