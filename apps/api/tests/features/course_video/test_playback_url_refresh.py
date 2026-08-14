from unittest.mock import patch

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
SIGNED = f"/api/hatch/course-video/media/{KEY}?exp=1&sig=abc"


def test_extracts_key_from_bare_storage_key():
    assert _storage_key_from_media_url(KEY) == KEY


def test_extracts_key_from_relative_page_url():
    url = f"https://salesnest.org/hatch/learn/modules/{KEY}"
    assert _storage_key_from_media_url(url) == KEY


def test_extracts_key_from_hmac_media_url():
    """HMAC paths contain /media/course-video/ as a substring — must keep the prefix."""
    assert _storage_key_from_media_url(SIGNED) == KEY
    assert (
        _storage_key_from_media_url(
            f"http://localhost:3000/api/hatch/course-video/media/{KEY}?exp=1&sig=abc"
        )
        == KEY
    )


def test_extracts_key_from_local_static_url():
    assert _storage_key_from_media_url(f"http://127.0.0.1:8000/media/course-video/{KEY}") == KEY


def test_refresh_never_returns_bare_key_when_signing_fails():
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=None,
        ),
        patch(
            "app.features.course_video.adapters.storage.hmac_media_url",
            return_value=SIGNED,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            side_effect=AssertionError("no head on serialize"),
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_CLOUDFRONT_DOMAIN = ""
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url({"videoUrl": KEY}, verify_object=False)
    assert out["videoUrl"] == SIGNED
    assert out["storageKey"] == KEY
    assert not out["videoUrl"].startswith("course-video/")


def test_refresh_clears_url_when_s3_object_missing():
    """Missing S3 key must not mint a HMAC URL when verify_object=True (heal path)."""
    with (
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            return_value=False,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        s.COURSE_VIDEO_LOCAL_MEDIA_DIR = "/tmp/missing-course-video-media"
        s.COURSE_VIDEO_WORK_DIR = "/tmp/missing-course-video-work"
        out = refresh_lesson_video_playback_url(
            {
                "videoUrl": KEY,
                "storageKey": KEY,
                "jobId": "6265f525-29b0-4355-bc41-632be9dc11fc",
            },
            verify_object=True,
        )
    assert out["videoUrl"] == ""


def test_refresh_fast_path_mints_without_s3_head():
    """Library course GET must not call s3_object_exists (event-loop stall)."""
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=SIGNED,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            side_effect=AssertionError("s3_object_exists must not run on serialize path"),
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url(
            {"videoUrl": KEY, "storageKey": KEY},
            verify_object=False,
        )
    assert out["videoUrl"] == SIGNED


def test_refresh_remints_signed_url_from_bare_key():
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=SIGNED,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            return_value=True,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "salesnest-dev-course-video"
        s.COURSE_VIDEO_CLOUDFRONT_DOMAIN = ""
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url(
            {
                "videoUrl": KEY,
                "jobId": "6265f525-29b0-4355-bc41-632be9dc11fc",
            }
        )
    assert out["videoUrl"] == SIGNED
    assert out["storageKey"] == KEY


def test_refresh_replaces_cloudfront_url_with_s3_media_url():
    cf = (
        "https://dclhdcshso1zs.cloudfront.net/"
        f"{KEY}?Expires=1&Signature=abc&Key-Pair-Id=K1C38P3CKKMWYG"
    )
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=SIGNED,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            return_value=True,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url({"videoUrl": cf})
    assert out["videoUrl"] == SIGNED
    assert out["storageKey"] == KEY
    assert "cloudfront.net" not in out["videoUrl"]


def test_localhost_hmac_media_url_is_playable():
    """Local FRONTEND_URL mints http://localhost…/api/hatch/course-video/media/…"""
    from app.features.course_video.heal_attachments import _is_browser_playable_url

    local = f"http://localhost:3000/api/hatch/course-video/media/{KEY}?exp=1&sig=abc"
    assert _is_browser_playable_url(local)
    assert _is_browser_playable_url(f"/api/hatch/course-video/media/{KEY}?exp=1&sig=abc")
    assert _is_browser_playable_url(f"http://127.0.0.1:8000/media/course-video/{KEY}")


def test_refresh_accepts_localhost_hmac_from_signed_playback():
    local = f"http://127.0.0.1:3000/api/hatch/course-video/media/{KEY}?exp=1&sig=abc"
    with (
        patch(
            "app.features.course_video.heal_attachments.signed_playback_url",
            return_value=local,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_object_exists",
            return_value=True,
        ),
        patch("app.features.course_video.heal_attachments.settings") as s,
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.COURSE_VIDEO_PUBLIC_BASE_URL = ""
        out = refresh_lesson_video_playback_url(
            {"videoUrl": KEY, "storageKey": KEY, "jobId": "6265f525-29b0-4355-bc41-632be9dc11fc"}
        )
    assert out["videoUrl"] == local
