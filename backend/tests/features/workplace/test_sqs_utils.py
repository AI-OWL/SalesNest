"""SQS retry helper tests."""

from app.features.workplace.sqs_utils import (
    backoff_visibility_timeout,
    should_abandon_message,
    sqs_receive_count,
)


def test_sqs_receive_count_defaults_to_one():
    assert sqs_receive_count({}) == 1
    assert sqs_receive_count({"Attributes": {"ApproximateReceiveCount": "3"}}) == 3


def test_should_abandon_at_max():
    assert should_abandon_message(receive_count=5, max_receive=5) is True
    assert should_abandon_message(receive_count=4, max_receive=5) is False


def test_backoff_visibility_grows_with_attempts():
    assert backoff_visibility_timeout(receive_count=1) == 60
    assert backoff_visibility_timeout(receive_count=3) == 240
