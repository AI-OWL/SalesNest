# Course Video Pipeline

Turn Hatch module theory into **deterministic animated training videos**.

```
Module content (DNA-grounded theory)
        │
        ▼
① LLM → structured scene JSON     (prompts/course_video/)
        │
        ▼
② Kokoro TTS → scene_N.wav         (adapters/kokoro.py)
        │
        ▼
③ Word timestamps                  (adapters/captions.py)
        │
        ▼
④ Remotion props JSON              (pipeline/step04)
        │
        ▼
⑤ Remotion CLI or ffmpeg fallback  (adapters/remotion_cli.py)
        │
        ▼
⑥ S3 / local + attach lesson_video block
```

## Folder map (API)

| Path | Purpose |
|------|---------|
| `schemas/scenes.py` | Contracts Remotion + LLM share |
| `pipeline/step01…06` | Ordered steps |
| `pipeline/orchestrator.py` | Runs a job end-to-end |
| `adapters/` | Kokoro, captions, S3, Remotion |
| `routes.py` | HTTP API |
| `worker.py` | SQS / DB poll worker |
| `content_extractor.py` | Theory text from Hatch blocks |

## HTTP API

Base: `/api/hatch/course-video` (admin)

- `POST /modules/{module_id}/videos` — start job (`{ "force": false }`)
- `GET  /modules/{module_id}/videos` — list jobs
- `GET  /videos/{job_id}` — poll status
- `POST /modules/{module_id}/videos/preview-script` — Step 1 only (debug)

## DB

```bash
psql "$DATABASE_URL" -f apps/api/migrations/course_video_jobs.sql
```

## Env (API)

| Variable | Purpose |
|----------|---------|
| `OPENAI_API_KEY` | Scene script LLM |
| `COURSE_VIDEO_KOKORO_URL` | Self-hosted Kokoro base URL (empty = silent WAV placeholders) |
| `COURSE_VIDEO_CAPTION_BACKEND` | `heuristic` (API default) \| `whisperx` (worker / CapCut-style) |
| `COURSE_VIDEO_RENDER_MODE` | `auto` \| `remotion` \| `ffmpeg_fallback` |
| `COURSE_VIDEO_REMOTION_DIR` | Path to `apps/course-video-remotion` |
| `COURSE_VIDEO_S3_BUCKET` | Output bucket (empty = local disk) |
| `COURSE_VIDEO_CLOUDFRONT_DOMAIN` | CDN host for public URLs |
| `COURSE_VIDEO_SQS_QUEUE_URL` | If set, worker consumes; else FastAPI BackgroundTasks |

## Remotion package

```bash
cd apps/course-video-remotion && npm install && npm run studio
```

## Worker (production)

```bash
cd apps/api
python -m app.features.course_video.worker
```

## What you still need to wire in ops

1. **Apply migration** `course_video_jobs.sql`
2. **Terraform** (S3 + CloudFront signed + SQS + worker) — see stack README under
   `infrastructure/awsdev/us-east-2/services/course-video/`
3. Paste `env_snippet` into backend + worker env; restart containers
4. **Worker image with WhisperX** (CapCut-style captions):
   ```bash
   docker build -f apps/api/Dockerfile -t salesnest-api .
   docker build -f apps/api/Dockerfile.course-video-worker \
     --build-arg BASE_IMAGE=salesnest-api:latest \
     -t salesnest-course-video-worker .
   ```
   Env on worker: `COURSE_VIDEO_CAPTION_BACKEND=whisperx`
5. **Kokoro TTS** — `COURSE_VIDEO_KOKORO_URL`
6. **Remotion** on worker for production frames (`COURSE_VIDEO_RENDER_MODE=remotion`)
7. **Auto-enqueue** is on by default (`COURSE_VIDEO_AUTO_ENQUEUE=true`) after:
   - Hatch generate-content
   - DNA → modules pipeline
   - Library course generation
