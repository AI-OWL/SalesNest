"""Drop photos and videos.

Local API runs keep bytes on disk. The GCP backend (gcpdev us-east4) stores them
in the private Cloud Storage bucket the Deploy workflow and the backend stack
both name salesnest-dev-deal-feed. The VM service account is the only writer.
"""

from __future__ import annotations

import logging
import re
import urllib.request
from pathlib import Path
from uuid import UUID, uuid4

from .algorithms import (
    MAX_IMAGE_BYTES,
    MAX_MEDIA,
    MAX_VIDEO_BYTES,
    MAX_VIDEO_SECONDS,
    clean_caption,
    image_signature_ok,
    validate_media_set,
)
from .errors import DealFeedError
from .schemas import MediaIn

logger = logging.getLogger(__name__)

_EXT = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
}
_MEDIA_NAME = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp|gif|mp4|webm|mov)$")
_BUCKET = "deal-feed"
# Matches infrastructure/gcpdev/us-east4/services/backend (environment = dev)
# and the bucket step in .github/workflows/deploy-gcp.yml.
DEAL_FEED_GCS_BUCKET = "salesnest-dev-deal-feed"
_ON_GCP: bool | None = None


def content_type_base(content_type: str | None) -> str:
    return (content_type or "").split(";", 1)[0].strip().lower()


def issue_storage_name(kind: str, content_type: str) -> str:
    base = content_type_base(content_type)
    ext = _EXT.get(base)
    if ext is None:
        raise DealFeedError(400, "Use a photo or a short video.")
    if kind == "image" and not base.startswith("image/"):
        raise DealFeedError(400, "That file is not a photo.")
    if kind == "video" and not base.startswith("video/"):
        raise DealFeedError(400, "That file is not a video.")
    return f"{uuid4().hex}.{ext}"


def extension_matches(name: str, content_type: str) -> bool:
    ext = name.rsplit(".", 1)[-1]
    return _EXT.get(content_type_base(content_type)) == ext


def parse_owned_media_name(url: str, dealership_id: UUID) -> str:
    prefix = f"/api/feed/media/{dealership_id}/"
    if not url.startswith(prefix):
        raise DealFeedError(400, "Attach media from this floor.")
    name = url[len(prefix) :]
    if not _MEDIA_NAME.fullmatch(name):
        raise DealFeedError(400, "That attachment is not from this floor.")
    return name


def resolve_media_store(db_mode: str, configured_bucket: str, on_gcp: bool) -> tuple[str, str]:
    """Pick local disk, the GCP bucket, or the Supabase fallback."""
    configured = (configured_bucket or "").strip()
    if configured:
        return "gcs", configured
    if (db_mode or "").strip().lower() == "local":
        return "local", ""
    if on_gcp:
        return "gcs", DEAL_FEED_GCS_BUCKET
    return "supabase", _BUCKET


def on_gcp_vm() -> bool:
    """True inside a GCE container, where the metadata server is reachable."""
    global _ON_GCP
    if _ON_GCP is None:
        _ON_GCP = _probe_gcp_metadata()
    return _ON_GCP


def _probe_gcp_metadata() -> bool:
    try:
        req = urllib.request.Request(
            "http://metadata.google.internal/computeMetadata/v1/instance/id",
            headers={"Metadata-Flavor": "Google"},
        )
        with urllib.request.urlopen(req, timeout=0.4) as resp:
            return resp.status == 200
    except Exception:
        return False


def media_type_for(name: str) -> str:
    ext = name.rsplit(".", 1)[-1]
    for content_type, candidate in _EXT.items():
        if candidate == ext:
            return content_type
    raise DealFeedError(400, "That attachment is not from this floor.")


class DealFeedMedia:
    """Stores Drop bytes on disk, in Cloud Storage, or in the Supabase fallback."""

    def __init__(self) -> None:
        self._storage = None
        self._choice: tuple[str, str] | None = None

    def _data(self):
        if self._storage is None:
            from app.features.storage.data import StorageData

            self._storage = StorageData()
        return self._storage

    def _store(self) -> tuple[str, str]:
        if self._choice is None:
            from app.core.config import settings

            self._choice = resolve_media_store(
                settings.DB_MODE,
                settings.GCS_MEDIA_BUCKET,
                on_gcp_vm(),
            )
        return self._choice

    def _path(self, dealership_id: UUID, name: str) -> Path:
        return self._data().LOCAL_STORAGE_PATH / "deal-feed" / str(dealership_id) / name

    def _object_key(self, dealership_id: UUID, name: str) -> str:
        return f"{dealership_id}/{name}"

    def _save_gcs(self, bucket_name: str, dealership_id: UUID, name: str, data: bytes) -> None:
        try:
            from google.cloud import storage
        except ImportError as exc:
            raise DealFeedError(502, "The photo or video could not be stored.") from exc
        try:
            blob = storage.Client().bucket(bucket_name).blob(self._object_key(dealership_id, name))
            blob.upload_from_string(data, content_type=media_type_for(name))
        except DealFeedError:
            raise
        except Exception as exc:
            logger.exception("Drop media upload failed for bucket %s", bucket_name)
            raise DealFeedError(502, "The photo or video could not be stored.") from exc

    def _read_gcs(self, bucket_name: str, dealership_id: UUID, name: str) -> bytes | None:
        try:
            from google.cloud import storage

            blob = storage.Client().bucket(bucket_name).blob(self._object_key(dealership_id, name))
            if not blob.exists():
                return None
            return blob.download_as_bytes()
        except Exception:
            logger.exception("Drop media read failed for bucket %s", bucket_name)
            return None

    def save(self, dealership_id: UUID, name: str, data: bytes) -> None:
        kind, bucket = self._store()
        if kind == "local":
            path = self._path(dealership_id, name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            return
        if kind == "gcs":
            self._save_gcs(bucket, dealership_id, name, data)
            return
        key = self._object_key(dealership_id, name)
        self._data().supabase.storage.from_(bucket).upload(
            key,
            data,
            {"content-type": media_type_for(name), "upsert": "true"},
        )

    def read(self, dealership_id: UUID, name: str) -> bytes | None:
        kind, bucket = self._store()
        if kind == "local":
            path = self._path(dealership_id, name)
            if not path.is_file():
                return None
            return path.read_bytes()
        if kind == "gcs":
            return self._read_gcs(bucket, dealership_id, name)
        try:
            return (
                self._data()
                .supabase.storage.from_(bucket)
                .download(self._object_key(dealership_id, name))
            )
        except Exception:
            return None

    def local_path(self, dealership_id: UUID, name: str) -> Path | None:
        kind, _bucket = self._store()
        if kind != "local":
            return None
        path = self._path(dealership_id, name)
        if path.is_file():
            return path
        return None

    def prepare_attachments(self, dealership_id: UUID, items: list[MediaIn]) -> list[dict]:
        """Row values for post_media, in the order the author attached them."""
        payload = [item.model_dump() for item in items]
        try:
            validate_media_set(payload)
        except ValueError as exc:
            raise DealFeedError(400, str(exc)) from exc
        prepared: list[dict] = []
        for index, item in enumerate(items):
            name = parse_owned_media_name(item.url, dealership_id)
            blob = self.read(dealership_id, name)
            if not blob:
                raise DealFeedError(400, "Upload the photo or video before you Drop it.")
            if item.type == "image":
                if len(blob) > MAX_IMAGE_BYTES or not image_signature_ok(blob):
                    raise DealFeedError(400, "That photo cannot go on the floor.")
            else:
                if len(blob) > MAX_VIDEO_BYTES:
                    raise DealFeedError(400, "That video is too heavy for the floor.")
                if item.duration_sec is None or item.duration_sec > MAX_VIDEO_SECONDS:
                    raise DealFeedError(400, "Keep the video under 90 seconds.")
            prepared.append(
                {
                    "media_type": item.type,
                    "storage_url": f"/api/feed/media/{dealership_id}/{name}",
                    "caption": clean_caption(item.caption),
                    "order_index": index,
                    "width": item.width,
                    "height": item.height,
                    "duration_sec": item.duration_sec,
                    "approved": True,
                }
            )
        return prepared


def upload_ticket(dealership_id: UUID, name: str) -> dict:
    url = f"/api/feed/media/{dealership_id}/{name}"
    return {
        "upload_url": url,
        "media_url": url,
        "method": "PUT",
        "max_video_seconds": MAX_VIDEO_SECONDS,
        "max_media": MAX_MEDIA,
    }
