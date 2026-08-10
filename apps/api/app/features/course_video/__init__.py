"""
Course Video Pipeline
=====================

Flow (one module → one MP4):

  Hatch module content (theory blocks)
       │
       ▼
  1) LLM → structured scene JSON   (not prose)
       │
       ▼
  2) Kokoro TTS → scene_N.wav
       │
       ▼
  3) WhisperX / heuristic → word timestamps
       │
       ▼
  4) Remotion props JSON (React scenes consume JSON)
       │
       ▼
  5) Remotion CLI / ffmpeg fallback → MP4
       │
       ▼
  6) S3 (+ CloudFront) → attach lesson_video block on module

Folder map:
  schemas/     → contracts (what every step reads/writes)
  adapters/    → external systems (Kokoro, captions, S3, Remotion)
  pipeline/    → ordered steps + orchestrator
  routes.py    → HTTP API (start / status / list)
  service.py   → job CRUD + enqueue
  worker.py    → background / SQS consumer entrypoint
"""

from .schemas.scenes import SceneType, VideoScene, VideoScript
from .service import CourseVideoService

__all__ = [
    "CourseVideoService",
    "SceneType",
    "VideoScript",
    "VideoScene",
]
