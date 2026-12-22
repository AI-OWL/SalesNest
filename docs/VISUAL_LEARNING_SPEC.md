# Visual learning: 3D product lessons and scenes

## Flow

1. **Upload.** In the course wizard (Course structure step, optional) or on the course page (*Product visuals*), an admin creates an asset (`product` or `scene`). They upload photos, video, or an existing GLB/`.splat`, and can paste document text for grounding.
2. **Analyze.** Endpoint: `POST /api/hatch/visual-assets/{id}/analyze`.
   - A vision LLM (`openai_vision_json`, strict schema) decides whether the content is product-related, labels each view's angle and quality, and suggests hotspots. Each hotspot must quote the source text verbatim.
   - `analysis.coverage_report` turns this into covered and missing angles, a recommendation, and a viability rating:
     - `uploaded_model`
     - `multi_view_mesh`: at least 8 usable views and at least 5 azimuths. Uses `trellis2`.
     - `splat`: video, or a scene with at least 20 photos. Uses `splatfacto`.
     - `single_image_preview`: one view only. Uses `triposr`, marked as a rough preview.
     - `insufficient`
     - `not_applicable`: not a physical product, so lessons keep the structured text flow.
   - If the asset has no pasted text but is linked to a course, analysis grounds on that course's generated lesson text.
3. **Approve.** Endpoint: `POST /{id}/approve`, with `mode: "3d" | "images"` and `allow_rough_preview`. Nothing generates without an admin click.
4. **Generate.** A background thread holds a Postgres advisory lock (`scheduler.py`) and moves the asset through `queued → generating → ready | failed`. It times out after `VISUAL_3D_JOB_TIMEOUT_MINUTES` and retries up to 2 times. Output is validated (GLB magic bytes, splat row size) and stored via the media store (local / GCS / Supabase) at `visual-assets/{org}/{asset}/{file}`.
5. **Review.** The admin previews the model, edits hotspot text, and places hotspots by clicking the mesh.
   - Hotspots *not* found in the documents are hidden from learners until approved.
6. **Attach.** Endpoint: `POST /{id}/attach`, which can be scoped to one module.
   - Sets `core_knowledge.visual` (type `interactive_3d`) on `lesson_sequence` blocks whose text mentions the subject. Unrelated lessons are skipped.
   - **Wizard-created assets:** these are `link`ed when the course job starts, and the scheduler attaches them once the course job and the asset are both ready (`attach_state=pending`).
7. **Learn.** `LessonSequenceScreen` renders `Interactive3DViewer` in the *Learn* step.
   - Features: orbit and zoom, numbered hotspots with the grounded explanation and source quote, exploded view for multi-mesh GLBs, and full view.
   - It falls back to labeled photos when the format is `images`, WebGL is missing, or the model fails to load.
   - Interactions (`hotspot_view`, `model_explore`) are recorded as ungraded rows in `hatch_lesson_step_attempts` (`correct = NULL`), so they never affect scores.

The `lesson_sequence` order (context → core_knowledge → why → guided → open → check) and its validator are unchanged. The visual is an optional field on `core_knowledge`.

## Self-hosted worker contract (`VISUAL_3D_PROVIDER=worker|auto`)

Run any open pipeline behind this HTTP API, for example TRELLIS.2 or TripoSR for image→GLB, and Nerfstudio Splatfacto / gsplat for photos or video→splat:

```
POST {VISUAL_3D_WORKER_URL}/jobs        multipart: asset_id, pipeline (trellis2|triposr|splatfacto), files[]
  → 200 {"job_id": "..."}
GET  {VISUAL_3D_WORKER_URL}/jobs/{id}
  → {"status": "running", "progress": 0-100}
  → {"status": "succeeded", "output_url": "/out/x.glb" | "https://...", "format": "glb" | "splat"}
  → {"status": "failed", "error": "..."}
```

- Auth: `Authorization: Bearer {VISUAL_3D_WORKER_TOKEN}`, if set.
- Splat output must be antimatter15 `.splat` (32-byte rows), which is what drei `<Splat>` loads. Convert `.ply` with a standard `ply→splat` script before returning it.
- Keep GLBs under 80 MB. Decimate and texture-compress in the worker, since mobile browsers struggle above about 30 MB.

## Commercial fallback (Meshy) and credit usage

- Used only when `MESHY_API_KEY` is set and no worker is available (`auto`), or when forced with `VISUAL_3D_PROVIDER=meshy`. Meshy is image→mesh only and cannot do `splatfacto`.
- One generation is one Meshy task: `image-to-3d` for a single photo, `multi-image-to-3d` for 2–4 photos. Texturing and remeshing are on.
- A retry (max 2 attempts) spends another task.
- Every submit is logged in `hatch_visual_assets.generation.provider_calls` as `{provider, external_id, at}`. Count those rows to reconcile the bill.
- Credit prices change, so check Meshy's current pricing page before enabling it. Tripo can be added as another provider in `providers.py` using the same submit/poll shape.

## Configuration (`apps/api/app/core/config.py`)

| Env | Default | Purpose |
| --- | --- | --- |
| `VISUAL_ASSET_JOBS_ENABLED` | `true` | Start the generation/attach scheduler |
| `VISUAL_ASSET_JOB_INTERVAL_SECONDS` | `20` | Poll interval |
| `VISUAL_3D_PROVIDER` | `auto` | `auto`, `worker`, `meshy`, `none` |
| `VISUAL_3D_WORKER_URL` / `VISUAL_3D_WORKER_TOKEN` | empty | Open pipeline worker |
| `MESHY_API_KEY` | empty | Paid fallback |
| `VISUAL_3D_JOB_TIMEOUT_MINUTES` | `60` | Generation timeout |

With no provider configured, admins can still use uploaded GLB/`.splat` files (Polycam, Luma, Nerfstudio exports) or labeled photos.

## Migration

```
cd apps/api
PYTHONPATH=. venv/bin/python scripts/apply_hatch_visual_assets_migration.py --dry-run
PYTHONPATH=. venv/bin/python scripts/apply_hatch_visual_assets_migration.py --apply   # after review
```

The migration is additive: one new table, `hatch_visual_assets`. Until it is applied, the scheduler idles and the API returns errors only for the visual-assets endpoints.
