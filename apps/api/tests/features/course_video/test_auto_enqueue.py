"""Auto-enqueue gating."""

from app.features.course_video import auto_enqueue


def test_auto_enqueue_respects_enabled_flag(monkeypatch):
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_ENABLED", False)
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", True)
    assert auto_enqueue.auto_enqueue_enabled() is False

    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_ENABLED", True)
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", False)
    assert auto_enqueue.auto_enqueue_enabled() is False

    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", True)
    assert auto_enqueue.auto_enqueue_enabled() is True
