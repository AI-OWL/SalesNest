"""Visual asset bytes: photos, walkaround video, and model outputs.

Same storage resolution as Drop media (local disk when DB_MODE=local, the GCS media
bucket on the GCP VM, Supabase otherwise). Objects live under ``visual-assets/``.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Optional
from uuid import UUID, uuid4

from app.features.deal_feed.media import on_gcp_vm, resolve_media_store

from .analysis import glb_ok, splat_ok

logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_VIDEO_BYTES = 150 * 1024 * 1024
MAX_MODEL_BYTES = 80 * 1024 * 1024
MAX_IMAGES = 60
MAX_VIDEOS = 2

_TYPES = {
    "image/jpeg": ("image", "jpg"),
    "image/png": ("image", "png"),
    "image/webp": ("image", "webp"),
    "video/mp4": ("video", "mp4"),
    "video/webm": ("video", "webm"),
    "video/quicktime": ("video", "mov"),
    "model/gltf-binary": ("model", "glb"),
    "application/octet-stream+splat": ("model", "splat"),
}
_EXT_TO_TYPE = {ext: ct for ct, (_k, ext) in _TYPES.items()}
_EXT_TO_TYPE["jpeg"] = "image/jpeg"
_NAME = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp|mp4|webm|mov|glb|splat)$")
_PREFIX = "visual-assets"


def classify_upload(filename: str, content_type: Optional[str]) -> tuple[str, str, str]:
    """``(kind, ext, content_type)``. Browsers send GLB/splat as octet-stream, so trust ext."""
    ext = (filename.rsplit(".", 1)[-1] if "." in filename else "").lower()
    ct = (content_type or "").split(";", 1)[0].strip().lower()
    if ext in ("glb", "splat"):
        ct = _EXT_TO_TYPE[ext]
    elif ct not in _TYPES and ext in _EXT_TO_TYPE:
        ct = _EXT_TO_TYPE[ext]
    if ct not in _TYPES:
        raise ValueError(
            f"{filename}: use JPG/PNG/WebP photos, MP4/WebM/MOV video, or a GLB/.splat model."
        )
    kind, out_ext = _TYPES[ct]
    return kind, out_ext, ct


def _image_signature_ok(data: bytes) -> bool:
    if data.startswith(b"\xff\xd8\xff") or data.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    return len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP"


def validate_bytes(kind: str, ext: str, data: bytes, filename: str) -> None:
    if not data:
        raise ValueError(f"{filename} is empty.")
    if kind == "image":
        if len(data) > MAX_IMAGE_BYTES:
            raise ValueError(f"{filename} is over {MAX_IMAGE_BYTES // (1024 * 1024)} MB.")
        if not _image_signature_ok(data):
            raise ValueError(f"{filename} is not a readable photo.")
    elif kind == "video":
        if len(data) > MAX_VIDEO_BYTES:
            raise ValueError(f"{filename} is over {MAX_VIDEO_BYTES // (1024 * 1024)} MB.")
    else:
        if len(data) > MAX_MODEL_BYTES:
            raise ValueError(f"{filename} is over {MAX_MODEL_BYTES // (1024 * 1024)} MB.")
        if ext == "glb" and not glb_ok(data):
            raise ValueError(f"{filename} is not a binary glTF (GLB) v2 model.")
        if ext == "splat" and not splat_ok(data):
            raise ValueError(f"{filename} is not a .splat Gaussian splat file.")


def new_name(ext: str) -> str:
    return f"{uuid4().hex}.{ext}"


def media_type_for(name: str) -> str:
    return _EXT_TO_TYPE.get(name.rsplit(".", 1)[-1], "application/octet-stream")


def valid_name(name: str) -> bool:
    return bool(_NAME.fullmatch(name or ""))


class VisualAssetMedia:
    def __init__(self) -> None:
        self._choice: tuple[str, str] | None = None
        self._storage = None

    def _data(self):
        if self._storage is None:
            from app.features.storage.data import StorageData

            self._storage = StorageData()
        return self._storage

    def _store(self) -> tuple[str, str]:
        if self._choice is None:
            from app.core.config import settings

            self._choice = resolve_media_store(
                settings.DB_MODE, settings.GCS_MEDIA_BUCKET, on_gcp_vm()
            )
        return self._choice

    def _key(self, org_id: UUID, asset_id: UUID, name: str) -> str:
        return f"{_PREFIX}/{org_id}/{asset_id}/{name}"

    def _path(self, org_id: UUID, asset_id: UUID, name: str) -> Path:
        return self._data().LOCAL_STORAGE_PATH / self._key(org_id, asset_id, name)

    def save(self, org_id: UUID, asset_id: UUID, name: str, data: bytes) -> None:
        if not valid_name(name):
            raise ValueError("Invalid media name")
        kind, bucket = self._store()
        if kind == "local":
            path = self._path(org_id, asset_id, name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            return
        key = self._key(org_id, asset_id, name)
        if kind == "gcs":
            from google.cloud import storage

            blob = storage.Client().bucket(bucket).blob(key)
            blob.upload_from_string(data, content_type=media_type_for(name))
            return
        self._data().supabase.storage.from_(bucket).upload(
            key, data, {"content-type": media_type_for(name), "upsert": "true"}
        )

    def read(self, org_id: UUID, asset_id: UUID, name: str) -> Optional[bytes]:
        if not valid_name(name):
            return None
        kind, bucket = self._store()
        if kind == "local":
            path = self._path(org_id, asset_id, name)
            return path.read_bytes() if path.is_file() else None
        key = self._key(org_id, asset_id, name)
        try:
            if kind == "gcs":
                from google.cloud import storage

                blob = storage.Client().bucket(bucket).blob(key)
                return blob.download_as_bytes() if blob.exists() else None
            return self._data().supabase.storage.from_(bucket).download(key)
        except Exception:
            logger.exception("visual asset media read failed key=%s", key)
            return None

    def local_path(self, org_id: UUID, asset_id: UUID, name: str) -> Optional[Path]:
        kind, _bucket = self._store()
        if kind != "local" or not valid_name(name):
            return None
        path = self._path(org_id, asset_id, name)
        return path if path.is_file() else None

    def delete(self, org_id: UUID, asset_id: UUID, name: str) -> None:
        if not valid_name(name):
            return
        kind, bucket = self._store()
        try:
            if kind == "local":
                self._path(org_id, asset_id, name).unlink(missing_ok=True)
            elif kind == "gcs":
                from google.cloud import storage

                storage.Client().bucket(bucket).blob(self._key(org_id, asset_id, name)).delete()
            else:
                self._data().supabase.storage.from_(bucket).remove(
                    [self._key(org_id, asset_id, name)]
                )
        except Exception:
            logger.warning("visual asset media delete failed name=%s", name, exc_info=True)
