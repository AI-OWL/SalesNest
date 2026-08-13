"""Store + serve rendered MP4 (local disk or private S3).

Playback does **not** use CloudFront. The API mints a same-origin HMAC URL;
the browser hits `/api/hatch/course-video/media/...` and we **stream** the MP4
from S3 (Range-aware). That needs only the media bucket + instance IAM
`s3:GetObject`. Streaming avoids MEDIA_ELEMENT_ERROR from S3 XML / CORS after
a 302 redirect.
"""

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
    Returns a same-origin HMAC playback URL (API streams MP4), else a local media URL.

    Never returns a bare `s3://…` URI or a CloudFront URL.
    """
    bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
    if bucket:
        _put_s3(local_path, bucket, storage_key)
        if not s3_object_exists(storage_key):
            raise RuntimeError(
                f"Upload reported success but s3://{bucket}/{storage_key} is not readable. "
                "Check API IAM s3:PutObject/s3:GetObject/s3:HeadObject on the media bucket."
            )
        signed = signed_playback_url(storage_key, expires_seconds=7 * 24 * 3600)
        if not signed:
            raise RuntimeError(
                "COURSE_VIDEO_S3_BUCKET is set but no S3 playback URL could be minted. "
                "Give the API instance s3:GetObject on the media bucket."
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


def _s3_client(*, connect_timeout: int = 3, read_timeout: int = 20):
    import boto3
    from botocore.config import Config

    region = (settings.AWS_REGION or "us-east-2").strip()
    return boto3.client(
        "s3",
        region_name=region,
        config=Config(
            connect_timeout=connect_timeout,
            read_timeout=read_timeout,
            retries={"max_attempts": 2, "mode": "standard"},
        ),
    )


def _put_s3(local_path: Path, bucket: str, key: str) -> None:
    content_type = mimetypes.guess_type(str(local_path))[0] or "video/mp4"
    client = _s3_client(connect_timeout=10, read_timeout=120)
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


MEDIA_PATH_PREFIX = "/api/hatch/course-video/media"


def _media_hmac_secrets() -> list[bytes]:
    """
    Secrets accepted for media HMAC (mint uses the first).

    Verify tries every configured secret so a worker that signed with
    CREDENTIALS_ENCRYPTION_KEY still plays when the API prefers
    COURSE_VIDEO_MEDIA_SIGNING_SECRET (or the reverse after a key rotate + remint).
    """
    found: list[bytes] = []
    seen: set[bytes] = set()
    for attr in (
        "COURSE_VIDEO_MEDIA_SIGNING_SECRET",
        "CREDENTIALS_ENCRYPTION_KEY",
        "SUPABASE_JWT_SECRET",
    ):
        val = (getattr(settings, attr, None) or "").strip()
        if not val:
            continue
        raw = val.encode("utf-8")
        if raw in seen:
            continue
        seen.add(raw)
        found.append(raw)
    if not found:
        found.append(b"salesnest-course-video-dev")
    return found


def _media_hmac_secret() -> bytes:
    return _media_hmac_secrets()[0]


def mint_media_token(object_key: str, expires_seconds: int = 3600) -> tuple[int, str]:
    import hashlib
    import hmac
    import time

    exp = int(time.time()) + max(60, int(expires_seconds))
    msg = f"{object_key}\n{exp}".encode("utf-8")
    sig = hmac.new(_media_hmac_secret(), msg, hashlib.sha256).hexdigest()
    return exp, sig


def verify_media_token(object_key: str, exp: int, sig: str) -> bool:
    import hashlib
    import hmac
    import time

    try:
        exp_i = int(exp)
    except (TypeError, ValueError):
        return False
    if exp_i < int(time.time()):
        return False
    if not sig or not object_key:
        return False
    msg = f"{object_key}\n{exp_i}".encode("utf-8")
    got = str(sig).strip().lower()
    for secret in _media_hmac_secrets():
        expected = hmac.new(secret, msg, hashlib.sha256).hexdigest()
        if hmac.compare_digest(expected, got):
            return True
    return False


def hmac_media_url(object_key: str, expires_seconds: int = 3600) -> str:
    """Same-origin URL the <video> element can load (no Authorization header).

    Always return a root-relative path. Absolute FRONTEND_URL hosts break local
    Next (no /api proxy) and are unnecessary in prod where ALB serves /api/*.
    """
    from urllib.parse import urlencode

    key = object_key.lstrip("/")
    exp, sig = mint_media_token(key, expires_seconds)
    qs = urlencode({"exp": exp, "sig": sig})
    return f"{MEDIA_PATH_PREFIX}/{key}?{qs}"


def s3_presigned_get(storage_key: str, expires_seconds: int = 3600) -> Optional[str]:
    bucket, key = _normalize_key(storage_key)
    if not bucket or not key:
        return None
    return _s3_presigned_get(bucket, key, expires_seconds)


def _s3_presigned_get(bucket: str, key: str, expires_seconds: int) -> Optional[str]:
    # Signing is local (no S3 network call). Do NOT PutBucketCors on the play
    # path — that hung the API and ALB returned 502. CORS is set in terraform.
    client = _s3_client()
    return client.generate_presigned_url(
        "get_object",
        Params={
            "Bucket": bucket,
            "Key": key,
            "ResponseContentType": "video/mp4",
        },
        ExpiresIn=expires_seconds,
    )


@lru_cache(maxsize=8)
def _ensure_media_bucket_cors(bucket: str) -> bool:
    """Allow the SalesNest origin to play presigned S3 MP4s (Range requests)."""
    origins = {
        "https://salesnest.org",
        "https://www.salesnest.org",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    }
    frontend = (getattr(settings, "FRONTEND_URL", None) or "").strip().rstrip("/")
    if frontend:
        origins.add(frontend)
    try:
        client = _s3_client(connect_timeout=3, read_timeout=5)
        client.put_bucket_cors(
            Bucket=bucket,
            CORSConfiguration={
                "CORSRules": [
                    {
                        "AllowedHeaders": ["*"],
                        "AllowedMethods": ["GET", "HEAD"],
                        "AllowedOrigins": sorted(origins),
                        "ExposeHeaders": [
                            "Accept-Ranges",
                            "Content-Length",
                            "Content-Range",
                            "Content-Type",
                            "ETag",
                        ],
                        "MaxAgeSeconds": 3600,
                    }
                ]
            },
        )
        logger.info("Applied course-video S3 CORS on %s", bucket)
        return True
    except Exception:
        logger.warning("Could not put CORS on %s (need s3:PutBucketCors)", bucket, exc_info=True)
        return False


def signed_playback_url(storage_key: str, expires_seconds: int = 3600) -> Optional[str]:
    """
    Mint a browser-playable URL.

    Production: same-origin `/api/hatch/course-video/media/...` (HMAC). The
    media route **streams** the MP4 from S3 (Range-aware). CloudFront is never used
    for playback. S3 bucket CORS includes salesnest.org for legacy presigned GETs only.
    Local: COURSE_VIDEO_PUBLIC_BASE_URL when no bucket is configured.
    """
    bucket, key = _normalize_key(storage_key)
    if not key:
        return None

    if bucket:
        return hmac_media_url(key, expires_seconds=expires_seconds)

    public_base = (getattr(settings, "COURSE_VIDEO_PUBLIC_BASE_URL", None) or "").strip()
    if public_base:
        return f"{public_base.rstrip('/')}/{key}"
    return None


def s3_object_exists(storage_key: str) -> bool:
    bucket, key = _normalize_key(storage_key)
    if not bucket or not key:
        return False
    from botocore.exceptions import ClientError

    try:
        _s3_client().head_object(Bucket=bucket, Key=key)
        return True
    except ClientError:
        return False


def s3_object_content_length(storage_key: str) -> Optional[int]:
    bucket, key = _normalize_key(storage_key)
    if not bucket or not key:
        return None
    from botocore.exceptions import ClientError

    try:
        head = _s3_client().head_object(Bucket=bucket, Key=key)
        return int(head.get("ContentLength") or 0)
    except ClientError:
        return None


def open_s3_mp4_stream(storage_key: str, range_header: Optional[str] = None):
    """
    Open an S3 GetObject stream for same-origin <video> playback.

    Returns (body_iterable, status_code, headers) or None if missing.
    Streaming through the API avoids MEDIA_ELEMENT_ERROR from S3 XML / CORS
    after a 302 redirect.
    """
    bucket, key = _normalize_key(storage_key)
    if not bucket or not key:
        return None
    from botocore.exceptions import ClientError

    client = _s3_client(connect_timeout=3, read_timeout=30)
    params: dict = {"Bucket": bucket, "Key": key}
    if range_header:
        params["Range"] = range_header
    try:
        obj = client.get_object(**params)
    except ClientError as exc:
        code = (exc.response or {}).get("Error", {}).get("Code", "")
        if code in ("404", "NoSuchKey", "NotFound", "InvalidRange"):
            return None
        raise

    status = 206 if range_header and obj.get("ContentRange") else 200
    headers = {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=300",
    }
    if obj.get("ContentLength") is not None:
        headers["Content-Length"] = str(obj["ContentLength"])
    if obj.get("ContentRange"):
        headers["Content-Range"] = obj["ContentRange"]
    if obj.get("ETag"):
        headers["ETag"] = obj["ETag"]

    body = obj["Body"]

    def _iter():
        try:
            while True:
                chunk = body.read(64 * 1024)
                if not chunk:
                    break
                yield chunk
        finally:
            try:
                body.close()
            except Exception:
                pass

    return _iter(), status, headers


def signed_get_url(storage_key: str, expires_seconds: int = 3600) -> Optional[str]:
    """Alias kept for callers — same as signed_playback_url."""
    return signed_playback_url(storage_key, expires_seconds=expires_seconds)
