# Stack: Course video (S3 + CloudFront + SQS + worker)

Creates private media storage and the async render queue for Hatch module videos.

| Resource | Purpose |
|----------|---------|
| S3 bucket | Private MP4s (`course-video/…` keys) |
| CloudFront + OAC | CDN; **signed URLs required** (not publicly scrapable) |
| Secrets Manager | RSA private key for CloudFront signing |
| SQS + DLQ | Job queue for Remotion/ffmpeg workers |
| IAM | Attached to backend (send) + worker (consume) |
| Optional EC2 ASG | CPU box running `python -m app.features.course_video.worker` |

## Depends on

Network, security-groups, backend ECR, **backend EC2** (for IAM role name).

## Apply

```bash
cd infrastructure/awsdev/us-east-2/services/backend/ec2
terraform init -backend-config=backend.hcl
terraform apply   # refreshes outputs: iam_role_name / iam_role_arn

cd ../course-video
cp backend.hcl.example backend.hcl   # if needed
terraform init -backend-config=backend.hcl
terraform plan -out=tfplan
terraform apply tfplan
terraform output env_snippet
```

Paste `env_snippet` into `/opt/salesnest/backend.env` and `/opt/salesnest/course-video-worker.env`, then restart containers.

After Kokoro TTS is applied (`services/kokoro-tts`), re-apply this stack with `-var='wire_kokoro_url=true'` so `env_snippet` includes `COURSE_VIDEO_KOKORO_URL`.

Snippet includes WhisperX + auto-enqueue defaults:

- `COURSE_VIDEO_CAPTION_BACKEND=whisperx`
- `COURSE_VIDEO_AUTO_ENQUEUE=true`

### Worker image (WhisperX captions)

Build/push the dedicated worker image (API base + ffmpeg + WhisperX):

```bash
docker build -f apps/api/Dockerfile -t salesnest-api .
docker build -f apps/api/Dockerfile.course-video-worker \
  --build-arg BASE_IMAGE=salesnest-api:latest \
  -t <account>.dkr.ecr.us-east-2.amazonaws.com/salesnest-api:course-video-worker .
```

Point the ASG/container at tag `course-video-worker` (Terraform default
`worker_container_image_tag`). Without WhisperX packages installed, the worker
falls back to heuristic captions.

CI builds this image on every main deploy and SSM-deploys it to the ASG via
`scripts/ci/deploy-course-video-worker-ssm.sh` (targets
`tag:aws:autoscaling:groupName`).

## Disable dedicated worker (run consumer on backend only)

```bash
terraform apply -var='enable_worker_ec2=false'
```
