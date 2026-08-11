from unittest.mock import patch
from uuid import UUID

from app.features.course_video.heal_attachments import (
    _storage_key_from_media_url,
    refresh_lesson_video_playback_url,
)

KEY = (
    "course-video/57cfe880-b3cc-4167-9b9e-cb0526767af5/"
    "1be8a05d-51fe-40cb-86c3-c891309aef47/"
    "67d00c83-828d-44a9-aef3-7b534ccf712f/"
    "6265f525-29b0-4355-bc41-632be9dc11fc.mp4"
)
SIGNED = (
    "https://dclhdcshso1zs.cloudfront.net/"
    f"{KEY}?Expires=1&Signature=abc&Key-Pair-Id=K1C38P3CKKMWYG"
)


def test_extracts_key_from_bare_storage_key():
    assert _storage_key_from_media_url(KEY) == KEY


def test_extracts_key_from_relative_page_url():
    url = f"https://salesnest.org/hatch/learn/modules/{KEY}"
    assert _storage_key_from_media_url(url) == KEY


def test_refresh_remints_signed_url_from_bare_key():
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=SIGNED,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "salesnest-dev-course-video"
        s.COURSE_VIDEO_CLOUDFRONT_DOMAIN = "dclhdcshso1zs.cloudfront.net"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url(
            {
                "videoUrl": KEY,
                "jobId": "6265f525-29b0-4355-bc41-632be9dc11fc",
            }
        )
    assert out["videoUrl"] == SIGNED
    assert out["storageKey"] == KEY


def test_refresh_never_returns_bare_key_when_signing_fails():
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=None,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_CLOUDFRONT_DOMAIN = "cdn.example.com"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url({"videoUrl": KEY})
    assert out["videoUrl"] == ""
    assert out["storageKey"] == KEY
