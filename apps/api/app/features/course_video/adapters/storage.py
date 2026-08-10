"""Store + serve rendered MP4 (local disk or S3 + CloudFront signed URLs)."""

from __future__ import annotations

import json
import logging
import mimetypes
import shutil
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Optional
from uuid import UUID

from app.config import settings

logger = logging.getLogger(__name__)


def work_dir_for_job(job_id: UUID) -> Path:
    root = Path(
        (getattr(settings, "COURSE_VIDEO_WORK_DIR", None) or "").strip()
        or str(Path(__file__).resolve().parents[4] / "storage" / "course_video")
    )
    path = root / str(job_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def storage_key_for_module(org_id: UUID, course_id: UUID, module_id: UUID, job_id: UUID) -> str:
    return f"course-video/{org_id}/{course_id}/{module_id}/{job_id}.mp4"


def upload_mp4(local_path: Path, storage_key: str) -> str:
    """
    Upload to S3 when COURSE_VIDEO_S3_BUCKET is set.
    Returns a CloudFront **signed** URL when CDN + signing key are configured,
    else an S3 presigned URL, else a local public/media URL.

    Never returns a bare `s3://…` URI — browsers cannot play those.
    """
    bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
    if bucket:
        _put_s3(local_path, bucket, storage_key)
        signed = signed_playback_url(storage_key, expires_seconds=7 * 24 * 3600)
        if not signed:
            raise RuntimeError(
                "COURSE_VIDEO_S3_BUCKET is set but no CloudFront/S3 signed URL could be minted. "
                "Configure COURSE_VIDEO_CLOUDFRONT_* signing or AWS credentials for presigned GETs."
            )
        return signed

    dest_root = Path(
        (getattr(settings, "COURSE_VIDEO_LOCAL_MEDIA_DIR", None) or "").strip()
        or str(Path(__file__).resolve().parents[4] / "storage" / "course_video_media")
    )
    dest = dest_root / storage_key
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(local_path, dest)
    public_base = (getattr(settings, "COURSE_VIDEO_PUBLIC_BASE_URL", None) or "").strip()
    if public_base:
        return f"{public_base.rstrip('/')}/{storage_key}"
    return str(dest)


def _put_s3(local_path: Path, bucket: str, key: str) -> None:
    import boto3

    region = (settings.AWS_REGION or "us-east-2").strip()
    client = boto3.client("s3", region_name=region)
    content_type = mimetypes.guess_type(str(local_path))[0] or "video/mp4"
    client.upload_file(str(local_path), bucket, key, ExtraArgs={"ContentType": content_type})
    logger.info("Uploaded course video s3://%s/%s", bucket, key)


def _normalize_key(storage_key: str) -> tuple[Optional[str], str]:
    """Return (bucket_or_none, key)."""
    bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip() or None
    key = storage_key
    if key.startswith("s3://"):
        parts = key[5:].split("/", 1)
        if len(parts) == 2:
            bucket, key = parts[0], parts[1]
    if "://" in key and not key.startswith("s3://"):
        # Full https URL — extract path after domain
        from urllib.parse import urlparse

        parsed = urlparse(key)
        key = parsed.path.lstrip("/")
    return bucket, key


@lru_cache(maxsize=1)
def _cf_signing_material() -> Optional[tuple[str, str]]:
    """
    Returns (key_pair_id, private_key_pem) or None.
    Prefers Secrets Manager ARN; falls back to env PEM + key pair id.
    """
    key_pair_id = (getattr(settings, "COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID", None) or "").strip()
    pem = (getattr(settings, "COURSE_VIDEO_CLOUDFRONT_PRIVATE_KEY_PEM", None) or "").strip()
    secret_arn = (
        getattr(settings, "COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN", None) or ""
    ).strip()

    if secret_arn:
        try:
            import boto3

            region = (settings.AWS_REGION or "us-east-2").strip()
            sm = boto3.client("secretsmanager", region_name=region)
            raw = sm.get_secret_value(SecretId=secret_arn)["SecretString"]
            data = json.loads(raw)
            key_pair_id = (data.get("key_pair_id") or key_pair_id or "").strip()
            pem = (data.get("private_key") or "").strip()
        except Exception:
            logger.exception("Failed to load CloudFront signing secret %s", secret_arn)
            return None

    if not key_pair_id or not pem:
        return None
    return key_pair_id, pem


def cloudfront_signed_url(object_key: str, expires_seconds: int = 3600) -> Optional[str]:
    """Mint a CloudFront signed URL for a private object key."""
    cdn = (getattr(settings, "COURSE_VIDEO_CLOUDFRONT_DOMAIN", None) or "").strip()
    material = _cf_signing_material()
    if not cdn or not material:
        return None

    key_pair_id, pem = material
    host = cdn.replace("https://", "").replace("http://", "").rstrip("/")
    url = f"https://{host}/{object_key.lstrip('/')}"
    expire_date = datetime.now(timezone.utc) + timedelta(seconds=expires_seconds)

    try:
        from botocore.signers import CloudFrontSigner
        from cryptography.hazmat.backends import default_backend
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding

        private_key = serialization.load_pem_private_key(
            pem.encode("utf-8"),
            password=None,
            backend=default_backend(),
        )

        def rsa_signer(message: bytes) -> bytes:
            return private_key.sign(message, padding.PKCS1v15(), hashes.SHA1())

        signer = CloudFrontSigner(key_pair_id, rsa_signer)
        return signer.generate_presigned_url(url, date_less_than=expire_date)
    except Exception:
        logger.exception("CloudFront URL signing failed")
        return None


def signed_playback_url(storage_key: str, expires_seconds: int = 3600) -> Optional[str]:
    """Prefer CloudFront signed URL; fall back to S3 presigned GET."""
    bucket, key = _normalize_key(storage_key)
    if not key:
        return None

    cf = cloudfront_signed_url(key, expires_seconds=expires_seconds)
    if cf:
        return cf

    if not bucket:
        return None
    import boto3

    region = (settings.AWS_REGION or "us-east-2").strip()
    client = boto3.client("s3", region_name=region)
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": bucket, "Key": key},
        ExpiresIn=expires_seconds,
    )


def signed_get_url(storage_key: str, expires_seconds: int = 3600) -> Optional[str]:
    """Alias kept for callers — same as signed_playback_url."""
    return signed_playback_url(storage_key, expires_seconds=expires_seconds)
