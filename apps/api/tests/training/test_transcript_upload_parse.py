"""Speaker parsing for uploaded call transcripts."""

from app.features.training.transcript_upload import (
    TranscriptUploadError,
    infer_rep_speaker,
    parse_transcript,
    preview_transcript,
)


def test_parses_named_speakers_and_continuations():
    raw = """
Alex: Hi Jordan, thanks for jumping on.
I wanted to ask about the fleet refresh.
Jordan: We already have a vendor.
Alex: What is working with them today?
""".strip()
    parsed = parse_transcript(raw)
    assert parsed.labeled is True
    assert parsed.speakers == ["Alex", "Jordan"]
    assert len(parsed.turns) == 3
    assert "fleet refresh" in parsed.turns[0].text
    assert infer_rep_speaker(parsed.speakers) is None


def test_rep_alias_is_suggested():
    raw = "\n".join(
        [
            "You: Opening line about the listing and why I called today.",
            "Customer: I am not sure we need this right now because budget is tight this quarter.",
            "You: What would make this worth a second look?",
            "Customer: Show me the difference versus the current vendor and the timeline.",
        ]
    )
    preview = preview_transcript(raw)
    assert preview["format"] == "speakers"
    assert preview["suggested_rep_speaker"] == "You"


def test_webvtt_voice_tags():
    raw = """WEBVTT

00:00:01.000 --> 00:00:04.000
<v Priya>Thanks for making time. I want to understand how you buy vehicles today and who else is involved.

00:00:05.000 --> 00:00:09.000
<v Sam>We are locked in with another dealer until next year and I do not want another pitch.
"""
    parsed = parse_transcript(raw)
    assert parsed.speakers == ["Priya", "Sam"]
    assert "another dealer" in parsed.turns[1].text


def test_short_transcript_is_rejected():
    try:
        preview_transcript("Hi there")
    except TranscriptUploadError as exc:
        assert exc.status_code == 400
    else:
        raise AssertionError("expected TranscriptUploadError")


def test_unlabeled_block_stays_unlabeled():
    raw = " ".join(["word"] * 50)
    parsed = parse_transcript(raw)
    assert parsed.labeled is False
    assert parsed.speakers == []
    preview = preview_transcript(raw)
    assert preview["format"] == "unlabeled"
