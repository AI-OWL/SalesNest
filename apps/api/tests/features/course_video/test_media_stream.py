"""Same-origin media streaming must never feed JSON/XML to <video>."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

from app.features.course_video.adapters.storage import open_s3_mp4_stream
from app.features.course_video.routes import play_course_video_media


def test_open_s3_stream_returns_mp4_headers():
    body = MagicMock()
    body.read.side_effect = [b"\x00\x00\x00\x18ftypmp42", b""]
    obj = {
        "Body": body,
        "ContentLength": 12,
        "ContentRange": None,
        "ETag": '"abc"',
    }
    client = MagicMock()
    client.get_object.return_value = obj

    with (
        patch("app.features.course_video.adapters.storage.settings") as s,
        patch("boto3.client", return_value=client),
    ):
        s.COURSE_VIDEO_S3_BUCKET = "bucket"
        s.AWS_REGION = "us-east-2"
        result = open_s3_mp4_stream("course-video/a.mp4")

    assert result is not None
    iterable, status, headers = result
    assert status == 200
    assert headers["Content-Type"] == "video/mp4"
    assert headers["Accept-Ranges"] == "bytes"
    assert b"".join(iterable).startswith(b"\x00\x00\x00\x18ftyp")


def test_media_hmac_fail_returns_empty_mp4_not_json():
    req = MagicMock()
    req.method = "GET"
    req.headers = {}
    with patch(
        "app.features.course_video.adapters.storage.verify_media_token",
        return_value=False,
    ):
        resp = play_course_video_media(
            "course-video/org/c/m/j.mp4",
            req,
            exp=9999999999,
            sig="bad",
        )
    assert resp.status_code == 403
    assert resp.media_type == "video/mp4"
    assert resp.body == b""


def test_media_redirects_to_presigned_s3():
    req = MagicMock()
    req.method = "GET"
    req.headers = {}
    with (
        patch(
            "app.features.course_video.routes._local_playback_no_s3_redirect",
            return_value=False,
        ),
        patch(
            "app.features.course_video.adapters.storage.verify_media_token",
            return_value=True,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_presigned_get",
            return_value="https://bucket.s3.us-east-2.amazonaws.com/course-video/a.mp4?X-Amz-Signature=x",
        ),
    ):
        resp = play_course_video_media(
            "course-video/org/c/m/j.mp4",
            req,
            exp=9999999999,
            sig="abc",
        )
    assert resp.status_code == 302
    assert "X-Amz-Signature" in resp.headers["location"]


def test_media_local_debug_streams_instead_of_302():
    req = MagicMock()
    req.method = "GET"
    req.headers = {}
    fake_body = iter([b"\x00\x00\x00\x18ftypmp42"])
    with (
        patch(
            "app.features.course_video.routes._local_playback_no_s3_redirect",
            return_value=True,
        ),
        patch(
            "app.features.course_video.adapters.storage.verify_media_token",
            return_value=True,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_presigned_get",
            side_effect=AssertionError("local playback must not 302 to S3"),
        ),
        patch(
            "app.features.course_video.heal_attachments._local_file_for_key",
            return_value=None,
        ),
        patch(
            "app.features.course_video.adapters.storage.open_s3_mp4_stream",
            return_value=(
                fake_body,
                200,
                {"Content-Type": "video/mp4", "Content-Length": "12", "Accept-Ranges": "bytes"},
            ),
        ),
    ):
        resp = play_course_video_media(
            "course-video/org/c/m/j.mp4",
            req,
            exp=9999999999,
            sig="abc",
        )
    assert resp.status_code == 200
    assert resp.media_type == "video/mp4"


def test_media_missing_returns_empty_mp4_not_json():
    req = MagicMock()
    req.method = "GET"
    req.headers = {}
    with (
        patch(
            "app.features.course_video.routes._local_playback_no_s3_redirect",
            return_value=False,
        ),
        patch(
            "app.features.course_video.adapters.storage.verify_media_token",
            return_value=True,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_presigned_get",
            return_value=None,
        ),
        patch(
            "app.features.course_video.adapters.storage.open_s3_mp4_stream",
            return_value=None,
        ),
        patch(
            "app.features.course_video.heal_attachments._local_file_for_key",
            return_value=None,
        ),
    ):
        resp = play_course_video_media(
            "course-video/org/c/m/j.mp4",
            req,
            exp=9999999999,
            sig="abc",
        )
    assert resp.status_code == 404
    assert resp.media_type == "video/mp4"
    assert resp.body == b""


def test_media_streams_when_presign_unavailable():
    req = MagicMock()
    req.method = "GET"
    req.headers = {}
    fake_body = iter([b"\x00\x00\x00\x18ftypmp42"])

    with (
        patch(
            "app.features.course_video.routes._local_playback_no_s3_redirect",
            return_value=False,
        ),
        patch(
            "app.features.course_video.adapters.storage.verify_media_token",
            return_value=True,
        ),
        patch(
            "app.features.course_video.adapters.storage.s3_presigned_get",
            return_value=None,
        ),
        patch(
            "app.features.course_video.adapters.storage.open_s3_mp4_stream",
            return_value=(
                fake_body,
                200,
                {"Content-Type": "video/mp4", "Content-Length": "12", "Accept-Ranges": "bytes"},
            ),
        ),
    ):
        resp = play_course_video_media(
            "course-video/org/c/m/j.mp4",
            req,
            exp=9999999999,
            sig="abc",
        )
    assert resp.status_code == 200
    assert resp.media_type == "video/mp4"
