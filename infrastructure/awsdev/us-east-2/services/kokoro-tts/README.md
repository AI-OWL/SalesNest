# Stack: Kokoro TTS (CPU)

Self-hosted [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) for course-video narration.

| Resource | Purpose |
|----------|---------|
| EC2 ASG (`t3.small`, same as LiveKit voice-agent) | Runs `ghcr.io/remsky/kokoro-fastapi-cpu` on port **8880** |
| Internal NLB | Stable VPC DNS for `COURSE_VIDEO_KOKORO_URL` (GitHub Actions / workers) |
| Security group | Ingress **8880** from backend SG, course-video worker SG, and VPC CIDR only — **not** `0.0.0.0/0` |
| SSM parameter | `/salesnest/<env>/course-video/COURSE_VIDEO_KOKORO_URL` |

## Apply

```bash
cd infrastructure/awsdev/us-east-2/services/kokoro-tts
terraform init -backend-config=backend.hcl
terraform plan -out=tfplan
terraform apply tfplan
terraform output kokoro_base_url
terraform output env_snippet
```

First boot pulls ~5GB; health may take several minutes. Verify from a VPC host:

```bash
curl -sS "http://$(terraform output -raw kokoro_nlb_dns_name):8880/health"
```

## GitHub Actions

Set repository variable:

```
COURSE_VIDEO_KOKORO_URL=<terraform output kokoro_base_url>
```

(Do **not** append `/v1/audio/speech` — the API adapter adds that path.)

Also paste `env_snippet` into `/opt/salesnest/backend.env` and `/opt/salesnest/course-video-worker.env`.

## Notes

- No built-in auth — keep NLB internal and SG locked down.
- CPU only (no GPU). Swap (2G) is enabled on the instance for the model on `t3.small`.
- Web UI (VPC only): `http://<nlb>:8880/web`
