from unittest.mock import patch

from app.core.config import Settings
from app.features.course_video.adapters.storage import (
    hmac_media_url,
    signed_playback_url,
    verify_media_token,
)
from app.features.course_video.service import _sqs_region


def test_signed_playback_uses_same_origin_media_not_cloudfront():
    with patch("app.features.course_video.adapters.storage.settings") as s:
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.FRONTEND_URL = "https://salesnest.org"
        s.COURSE_VIDEO_MEDIA_SIGNING_SECRET = "test-secret"
        s.CREDENTIALS_ENCRYPTION_KEY = ""
        s.SUPABASE_JWT_SECRET = ""
        url = signed_playback_url("course-video/a.mp4")
    assert url.startswith("/api/hatch/course-video/media/course-video/a.mp4?")
    assert "cloudfront.net" not in url
    assert "Key-Pair-Id" not in url
    assert not url.startswith("http")


def test_media_token_roundtrip():
    with patch("app.features.course_video.adapters.storage.settings") as s:
        s.COURSE_VIDEO_MEDIA_SIGNING_SECRET = "test-secret"
        s.CREDENTIALS_ENCRYPTION_KEY = ""
        s.SUPABASE_JWT_SECRET = ""
        s.FRONTEND_URL = ""
        url = hmac_media_url("course-video/a.mp4", expires_seconds=120)
        from urllib.parse import parse_qs, urlsplit

        qs = parse_qs(urlsplit(url).query)
        assert verify_media_token("course-video/a.mp4", int(qs["exp"][0]), qs["sig"][0])
        assert not verify_media_token("course-video/a.mp4", int(qs["exp"][0]), "deadbeef")


def test_media_token_accepts_secondary_secret():
    """Worker may have signed with CREDENTIALS while API mints with MEDIA secret."""
    import hashlib
    import hmac
    import time

    key = "course-video/a.mp4"
    exp = int(time.time()) + 120
    sig = hmac.new(b"legacy-creds-key", f"{key}\n{exp}".encode(), hashlib.sha256).hexdigest()
    with patch("app.features.course_video.adapters.storage.settings") as s:
        s.COURSE_VIDEO_MEDIA_SIGNING_SECRET = "primary-media-secret"
        s.CREDENTIALS_ENCRYPTION_KEY = "legacy-creds-key"
        s.SUPABASE_JWT_SECRET = ""
        assert verify_media_token(key, exp, sig)


def test_prod_settings_fill_empty_s3_and_sqs():
    s = Settings.model_validate(
        {
            "DEBUG": False,
            "DB_MODE": "local",
            "FRONTEND_URL": "https://salesnest.org",
            "COURSE_VIDEO_S3_BUCKET": "",
            "COURSE_VIDEO_SQS_QUEUE_URL": "",
        }
    )
    assert s.COURSE_VIDEO_S3_BUCKET == "salesnest-dev-course-video-528757816162"
    assert s.COURSE_VIDEO_SQS_QUEUE_URL.endswith("salesnest-dev-course-video-jobs")


def test_local_debug_keeps_empty_course_video_aws():
    s = Settings.model_validate(
        {
            "DEBUG": True,
            "FRONTEND_URL": "http://localhost:3000",
            "COURSE_VIDEO_S3_BUCKET": "",
            "COURSE_VIDEO_SQS_QUEUE_URL": "",
        }
    )
    assert s.COURSE_VIDEO_S3_BUCKET == ""
    assert not s.COURSE_VIDEO_SQS_QUEUE_URL


def test_sqs_region_from_queue_url():
    assert (
        _sqs_region(
            "https://sqs.us-east-2.amazonaws.com/528757816162/salesnest-dev-course-video-jobs",
            "us-east-1",
        )
        == "us-east-2"
    )
