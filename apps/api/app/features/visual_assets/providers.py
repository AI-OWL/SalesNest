"""3D generation providers behind one submit/poll contract.

- ``worker``: self-hosted open pipeline (TRELLIS.2 / TripoSR image→GLB, Nerfstudio
  Splatfacto video/photos→.splat). Contract documented in docs/VISUAL_LEARNING_SPEC.md.
- ``meshy``: commercial fallback (paid credits per task).

Sync httpx: called from the background job thread, never from a request handler.
"""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass
from typing import List, Optional, Sequence

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_TIMEOUT = httpx.Timeout(60.0, connect=15.0)
_DOWNLOAD_TIMEOUT = httpx.Timeout(180.0, connect=15.0)
MESHY_BASE = "https://api.meshy.ai/openapi/v1"


@dataclass
class InputFile:
    name: str
    content_type: str
    data: bytes


@dataclass
class PollResult:
    status: str  # running | succeeded | failed
    progress: int = 0
    output: Optional[bytes] = None
    output_format: str = ""
    error: str = ""


def available_providers() -> List[str]:
    choice = (settings.VISUAL_3D_PROVIDER or "auto").strip().lower()
    worker = bool(settings.VISUAL_3D_WORKER_URL.strip())
    meshy = bool(settings.MESHY_API_KEY.strip())
    if choice == "none":
        return []
    if choice == "worker":
        return ["worker"] if worker else []
    if choice == "meshy":
        return ["meshy"] if meshy else []
    return [p for p, ok in (("worker", worker), ("meshy", meshy)) if ok]


def provider_supports(provider: str, pipeline: str) -> bool:
    # Meshy is image→mesh only; splatting from video needs the open worker.
    return provider == "worker" or pipeline != "splatfacto"


def choose_provider(pipeline: str) -> Optional[str]:
    return next((p for p in available_providers() if provider_supports(p, pipeline)), None)


def _worker_headers() -> dict:
    token = settings.VISUAL_3D_WORKER_TOKEN.strip()
    return {"Authorization": f"Bearer {token}"} if token else {}


def _worker_url(path: str) -> str:
    return settings.VISUAL_3D_WORKER_URL.rstrip("/") + path


def _meshy_headers() -> dict:
    return {"Authorization": f"Bearer {settings.MESHY_API_KEY.strip()}"}


def submit(provider: str, *, asset_id: str, pipeline: str, inputs: Sequence[InputFile]) -> str:
    """Start a job and return the provider's job id. Raises on failure."""
    if not inputs:
        raise ValueError("No usable photos or video to generate from.")
    if provider == "worker":
        files = [("files", (f.name, f.data, f.content_type)) for f in inputs]
        with httpx.Client(timeout=_DOWNLOAD_TIMEOUT) as client:
            r = client.post(
                _worker_url("/jobs"),
                headers=_worker_headers(),
                data={"asset_id": asset_id, "pipeline": pipeline},
                files=files,
            )
            r.raise_for_status()
            job_id = str(r.json().get("job_id") or "")
    elif provider == "meshy":
        images = [f for f in inputs if f.content_type.startswith("image/")][:4]
        if not images:
            raise ValueError("Meshy needs at least one photo.")
        uris = [
            f"data:{f.content_type};base64,{base64.b64encode(f.data).decode('ascii')}"
            for f in images
        ]
        if len(uris) == 1:
            path, body = "/image-to-3d", {"image_url": uris[0]}
        else:
            path, body = "/multi-image-to-3d", {"image_urls": uris}
        body.update({"should_texture": True, "should_remesh": True})
        with httpx.Client(timeout=_DOWNLOAD_TIMEOUT) as client:
            r = client.post(MESHY_BASE + path, headers=_meshy_headers(), json=body)
            r.raise_for_status()
            job_id = f"{path.strip('/')}:{r.json().get('result') or ''}"
    else:
        raise ValueError(f"Unknown 3D provider: {provider}")
    if not job_id or job_id.endswith(":"):
        raise RuntimeError(f"{provider} did not return a job id")
    return job_id


def _download(url: str, headers: dict) -> bytes:
    with httpx.Client(timeout=_DOWNLOAD_TIMEOUT, follow_redirects=True) as client:
        r = client.get(url, headers=headers)
        r.raise_for_status()
        return r.content


def poll(provider: str, job_id: str) -> PollResult:
    if provider == "worker":
        with httpx.Client(timeout=_TIMEOUT) as client:
            r = client.get(_worker_url(f"/jobs/{job_id}"), headers=_worker_headers())
            r.raise_for_status()
            body = r.json()
        status = str(body.get("status") or "").lower()
        if status == "succeeded":
            url = str(body.get("output_url") or "")
            if not url.startswith("http"):
                url = _worker_url(url if url.startswith("/") else f"/{url}")
            fmt = str(body.get("format") or "glb").lower()
            return PollResult("succeeded", 100, _download(url, _worker_headers()), fmt)
        if status == "failed":
            return PollResult("failed", error=str(body.get("error") or "Worker job failed"))
        return PollResult("running", int(body.get("progress") or 0))
    if provider == "meshy":
        path, _, task_id = job_id.partition(":")
        with httpx.Client(timeout=_TIMEOUT) as client:
            r = client.get(f"{MESHY_BASE}/{path}/{task_id}", headers=_meshy_headers())
            r.raise_for_status()
            body = r.json()
        status = str(body.get("status") or "").upper()
        if status == "SUCCEEDED":
            url = str((body.get("model_urls") or {}).get("glb") or "")
            if not url:
                return PollResult("failed", error="Meshy finished without a GLB")
            return PollResult("succeeded", 100, _download(url, {}), "glb")
        if status in ("FAILED", "CANCELED", "EXPIRED"):
            err = (body.get("task_error") or {}).get("message") or f"Meshy task {status.lower()}"
            return PollResult("failed", error=str(err))
        return PollResult("running", int(body.get("progress") or 0))
    raise ValueError(f"Unknown 3D provider: {provider}")
