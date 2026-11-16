"""Real Call Capture transcripts stay out of learner content."""

from app.llm_guardrails.transcript_guard import raw_transcript_error


def test_captured_call_transcript_is_blocked():
    payload = {
        "type": "spot_the_mistake",
        "captured_call_id": "call-1",
        "lines": ["Rep: we can do 20% off"],
    }
    assert raw_transcript_error(payload)


def test_company_information_example_is_allowed():
    payload = {
        "type": "spot_the_mistake",
        "provenance": "verified",
        "source_ids": ["objections.price"],
        "lines": ["Rep: we can do 20% off"],
    }
    assert raw_transcript_error(payload) is None


def test_explicit_call_capture_source_is_blocked_until_anonymized():
    assert raw_transcript_error({"source": "call_capture", "text": "buyer said no"})
    assert (
        raw_transcript_error(
            {"source": "call_capture", "anonymized": True, "text": "buyer said no"}
        )
        is None
    )
