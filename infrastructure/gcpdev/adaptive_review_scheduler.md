# Adaptive Review — Cloud Scheduler wiring (GCP)

Use when moving off the in-process loop (`ADAPTIVE_REVIEW_SCHEDULER_ENABLED`).

## Service account

Least privilege: `roles/run.invoker` on the API Cloud Run service only.

## Jobs

| Schedule | Endpoint |
|---|---|
| `0 * * * *` | `POST /api/internal/adaptive-review/jobs/schedule-notifications` |
| `5 * * * *` | `POST /api/internal/adaptive-review/jobs/dispatch-notifications` |
| `15 3 * * *` | `POST /api/internal/adaptive-review/jobs/recompute-mastery` |
| `30 3 * * *` | `POST /api/internal/adaptive-review/jobs/course-checkin-scheduler` |
| `45 3 * * *` | `POST /api/internal/adaptive-review/jobs/generate-missing-questions` |

Header: `X-Internal-Job-Token: $ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN`  
(or OIDC audience matching Cloud Run).

Example:

```bash
gcloud scheduler jobs create http ar-schedule-notifications \
  --schedule="0 * * * *" \
  --uri="https://API_HOST/api/internal/adaptive-review/jobs/schedule-notifications" \
  --http-method=POST \
  --headers="X-Internal-Job-Token=TOKEN"
```
