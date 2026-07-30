"""LiveKit token helpers — room naming + URL normalization."""

from app.voice.livekit.token_service import _livekit_http_url, room_name_for_session


def test_room_name_for_session():
    assert room_name_for_session("abc-123").endswith("abc-123")
    assert "salesnest" in room_name_for_session("abc-123")


def test_livekit_http_url_normalizes_wss(monkeypatch):
    from app.voice.livekit import token_service as ts

    monkeypatch.setattr(ts.livekit_settings, "LIVEKIT_URL", "wss://example.livekit.cloud")
    assert _livekit_http_url() == "https://example.livekit.cloud"

    monkeypatch.setattr(ts.livekit_settings, "LIVEKIT_URL", "ws://localhost:7880")
    assert _livekit_http_url() == "http://localhost:7880"
