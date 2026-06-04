# DNA module generation via Amazon SQS (load leveling)

When `DNA_MODULE_GENERATION_SQS_QUEUE_URL` is set, `POST /api/hatch/admin/course/generate-modules` **creates a DB job**, **enqueues work to SQS**, and responds with **HTTP 202** and a `job_id`. Clients poll:

`GET /api/hatch/admin/course/generate-modules/jobs/{job_id}`

until `status` is `succeeded` (then use `course_id`) or `failed` (see `error`).

If the queue URL is **unset**, the same endpoint runs **synchronously** (previous behavior).

## 1. Database

Apply the migration that creates `hatch_module_generation_jobs`:

- `backend/migrations/hatch_module_generation_jobs.sql`

## 2. Create the SQS queue (AWS console or CLI)

Example CLI (Standard queue, 20s long polling is fine; tune visibility timeout to your worst-case OpenAI + DB time):

```bash
aws sqs create-queue \
  --queue-name salesnest-dna-module-generation \
  --attributes VisibilityTimeout=600,ReceiveMessageWaitTimeSeconds=20
```

Copy the **Queue URL** from the output (or from the SQS console). Optionally attach a **dead-letter queue** and `maxReceiveCount` for retries in production.

## 3. IAM

**API / web process** (send only):

- `sqs:SendMessage` on the queue ARN.

**Worker process** (poll):

- `sqs:ReceiveMessage`, `sqs:DeleteMessage`, `sqs:GetQueueAttributes`
- Optionally `sqs:ChangeMessageVisibility` if you extend backoff/retry logic.

Grant credentials via the usual mechanism your app uses (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`, instance role, ECS task role, etc.).

## 4. Environment variables

| Variable | Purpose |
|----------|---------|
| `AWS_REGION` | Region of the queue (defaults to `us-east-1` in code if unset). |
| `DNA_MODULE_GENERATION_SQS_QUEUE_URL` | Full queue URL; **if set**, async mode is enabled. |
| `DNA_MODULE_GENERATION_VISIBILITY_TIMEOUT_SECONDS` | Minimum visibility timeout requested on receive (code uses at least 300s vs this setting). |

See `backend/.env.example` for commented placeholders.

## 5. Run the worker

From the `backend` directory, with DB and OpenAI credentials same as the API:

```bash
cd apps/api
export PYTHONPATH=.
python -m app.features.hatch_admin.dna_module_generation_worker
```

**Concurrency:** one process handles **one message at a time** (single-threaded poll loop). To respect a tight OpenAI RPM limit, run **N** processes only when your account allows **N** concurrent generations. Scaling out workers increases parallelism and can bring back rate limits if it exceeds OpenAI quotas.

## 6. Message shape

JSON body sent to SQS:

```json
{
  "job_id": "...",
  "organization_id": "...",
  "initiated_by_id": "..."
}
```

The worker deletes the message after each attempt (success or failure); failed jobs remain visible in Postgres with `status=failed`. For infinite-retry semantics, use a DLQ and/or change deletion policy.
