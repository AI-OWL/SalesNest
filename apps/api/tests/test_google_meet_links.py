"""Tests for Google Meet link extraction from Calendar events."""

from app.call_capture.bot.google_meet_links import (
    event_is_actionable,
    extract_google_meet_url,
    parse_event_datetime,
)


def test_extract_hangout_link():
    event = {"hangoutLink": "https://meet.google.com/abc-defg-hij"}
    assert extract_google_meet_url(event) == "https://meet.google.com/abc-defg-hij"


def test_extract_conference_data():
    event = {
        "conferenceData": {
            "entryPoints": [
                {"entryPointType": "video", "uri": "https://meet.google.com/xyz-abcd-efg"}
            ]
        }
    }
    assert extract_google_meet_url(event) == "https://meet.google.com/xyz-abcd-efg"


def test_extract_from_description():
    event = {
        "description": "Join at https://meet.google.com/aaa-bbbb-ccc for the call.",
    }
    assert extract_google_meet_url(event) == "https://meet.google.com/aaa-bbbb-ccc"


def test_skips_cancelled_event():
    event = {
        "status": "cancelled",
        "hangoutLink": "https://meet.google.com/abc-defg-hij",
        "start": {"dateTime": "2026-06-17T15:00:00Z"},
    }
    assert event_is_actionable(event, rep_email="rep@example.com") is False


def test_parse_event_datetime():
    event = {"start": {"dateTime": "2026-06-17T15:00:00Z"}}
    dt = parse_event_datetime(event, "start")
    assert dt is not None
    assert dt.year == 2026
