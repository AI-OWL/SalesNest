# Course Video Pipeline

Turn each Hatch **theory lesson** (`read` / `read_*`) into a short **studio professor + digital glass board** lecture, then the learner reads that lesson’s theory.

Layout: stylized instructor (left third) · cyan/amber glass board (right two-thirds) · 5 phases (`hook` → `model` → `deep_dive` → `application` → `synthesis`).

Flow inside a module:

```
intro → [video → theory] × N → quiz / activities → assessment → complete
```

```
Theory lesson content (one read block)
        │
        ▼
① LLM / teaching_script → 5-phase VideoScript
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
⑤ Remotion studio composition or ffmpeg studio fallback
        │
        ▼
⑥ S3 / local + attach lesson_video immediately before that theory block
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
| `COURSE_VIDEO_S3_BUCKET` | Output bucket (empty = local disk under `storage/course_video_media`) |
| `COURSE_VIDEO_PUBLIC_BASE_URL` | Local/dev public prefix (e.g. `http://localhost:8000/media/course-video`) |
| `COURSE_VIDEO_SQS_QUEUE_URL` | If set, worker consumes; else FastAPI BackgroundTasks |
| `COURSE_VIDEO_CLOUDFRONT_*` | Unused for playback. Videos play via S3 (same-origin `/api/hatch/course-video/media` → presigned GET). |

### Storage contract (prod)

1. Worker/API uploads MP4 to `s3://$COURSE_VIDEO_S3_BUCKET/course-video/{org}/{course}/{module}/{job}.mp4`
2. Block content stores `storageKey` + a same-origin HMAC `videoUrl` (`/api/hatch/course-video/media/...`)
3. Learner APIs refresh `videoUrl` from `storageKey` on read. The media route 302s to an S3 presigned GET.
4. CloudFront is not required. If S3 is configured but a playback URL cannot be minted, upload errors (we do not persist unplayable `s3://` URLs).

Local: leave `COURSE_VIDEO_S3_BUCKET` empty and set `COURSE_VIDEO_PUBLIC_BASE_URL` — files are copied to `apps/api/storage/course_video_media/` and served at `/media/course-video/...`.


## Local smoke test

AWS SQS/S3/Kokoro NLB are not reachable from a laptop. Use local overrides:

```bash
# Unit tests
./scripts/dev/course-video-local.sh test

# Migration (once)
./scripts/dev/course-video-local.sh migrate

# Optional: real TTS on localhost:8880
./scripts/dev/course-video-local.sh kokoro
# then set COURSE_VIDEO_KOKORO_URL=http://127.0.0.1:8880 in apps/api/.env.course-video.local

# Full pipeline → local MP4 under apps/api/storage/course_video/
./scripts/dev/course-video-local.sh smoke
# or: ./scripts/dev/course-video-local.sh smoke <module_uuid>

# API with local overrides (in-process jobs, no SQS)
./scripts/dev/course-video-local.sh api
```

Overrides live in `apps/api/.env.course-video.local` (gitignored).

## Remotion package

```bash
cd apps/course-video-remotion && npm install && npm run studio
```

## Worker (production)

```bash
cd apps/api
python course_video_worker.py
# equivalent: python -m app.features.course_video.worker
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
   - Hatch `ContentGenerator.generate_content` (all courses)
   - Hatch generate-content route
   - DNA → modules pipeline
   - Library course generation
   - New-hire DNA module regeneration
8. **Script style** defaults to `COURSE_VIDEO_SCRIPT_MODE=teaching_script` — the mid-paced
   animated sales-training style (no tutor board). Set `llm` only for experiments.
