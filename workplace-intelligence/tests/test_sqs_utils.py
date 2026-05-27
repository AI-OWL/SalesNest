"""Intelligence worker SQS retry helpers."""

from workplace_intel.sqs_utils import (
    backoff_visibility_timeout,
    should_abandon_message,
    sqs_receive_count,
)


def test_receive_count_parsing():
    assert sqs_receive_count({"Attributes": {"ApproximateReceiveCount": "2"}}) == 2


def test_should_abandon_uses_env_default(monkeypatch):
    monkeypatch.setenv("WORKPLACE_INTELLIGENCE_MAX_RECEIVE_COUNT", "3")
    assert should_abandon_message(receive_count=3) is True
    assert should_abandon_message(receive_count=2) is False


def test_backoff_capped():
    assert backoff_visibility_timeout(receive_count=10) <= 900
