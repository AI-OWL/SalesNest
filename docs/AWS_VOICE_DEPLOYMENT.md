# AWS deployment — LiveKit voice (Training Hub + Hatch assessments)

Voice calls use **three pieces** in production:

| Component | Where it runs | Role |
|-----------|---------------|------|
| **API** (`apps/api`) | Backend EC2 → `backend` container | Mints LiveKit tokens, builds prompts, scores sessions |
| **Voice worker** (`apps/voice-agent`) | Dedicated EC2 **`salesnest-voice-agent`** → container `salesnest-voice-agent` | Joins LiveKit rooms, STT/LLM/TTS, posts transcript back |
| **LiveKit Cloud** | External (livekit.io) | WebRTC media + agent dispatch |

The frontend only talks to your API; it never needs LiveKit keys at build time.

---

## One-time setup (before first voice deploy)

### 1. LiveKit Cloud

1. Open [LiveKit Cloud](https://cloud.livekit.io) → your project.
2. Copy **URL**, **API key**, **API secret**.
3. Under **Agents**, ensure dispatch name **`salesnest-voice`** exists (must match `LIVEKIT_AGENT_NAME`).

### 2. Generate shared internal secret

Used by API ↔ voice worker (not user-facing):

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

Save as `VOICE_AGENT_INTERNAL_SECRET` — **same value on API and voice worker**.

### 3. Terraform (new ECR repo + GitHub OIDC)

From repo root, apply in order (use your existing `backend.hcl` / state bucket):

```bash
# Voice-agent ECR repository
cd infrastructure/awsdev/us-east-2/services/voice-agent/ecr
cp backend.hcl.example backend.hcl
terraform init -backend-config=backend.hcl
terraform apply

# Dedicated voice-agent EC2 (Name tag: salesnest-voice-agent)
cd ../ec2
cp backend.hcl.example backend.hcl
terraform init -backend-config=backend.hcl
terraform apply
# Note outputs: instance_id → GitHub secret VOICE_AGENT_INSTANCE_ID

# Security groups (voice-agent SG + backend ingress) — if not already applied
cd ../../../common/security-groups
cp backend.hcl.example backend.hcl   # if needed
terraform init -backend-config=backend.hcl
terraform apply

# Allow GitHub Actions to push to the new repo
cd ../../../account/github-oidc
terraform apply
```

Optional: re-apply backend EC2 if you want the larger disk (60GB) and `/opt/salesnest/voice-agent.env` created automatically:

```bash
cd ../../services/backend/ec2
terraform apply
```

If you skip EC2 re-apply, SSH to the backend instance once and run:

```bash
sudo mkdir -p /opt/salesnest
sudo touch /opt/salesnest/voice-agent.env
sudo chmod 600 /opt/salesnest/voice-agent.env
```

### 4. GitHub Actions — secrets & variables

**Settings → Secrets and variables → Actions**

Run `./infrastructure/scripts/get-github-secrets-and-vars.sh` for instance IDs and ECR names.

#### New **secrets**

| Secret | Example / notes |
|--------|-----------------|
| `LIVEKIT_API_KEY` | From LiveKit Cloud |
| `LIVEKIT_API_SECRET` | From LiveKit Cloud |
| `VOICE_AGENT_INTERNAL_SECRET` | Random string (step 2) |
| `DEEPGRAM_API_KEY` | STT for voice worker |
| `VOICE_AGENT_INSTANCE_ID` | First host ID (backwards compatible) |
| `VOICE_AGENT_INSTANCE_IDS` | Comma-separated all host IDs from terraform `instance_ids` output (required for multi-host) |

(`OPENAI_API_KEY` should already exist.)

#### New **variables**

| Variable | Value |
|----------|--------|
| `LIVEKIT_URL` | `wss://your-project.livekit.cloud` |
| `LIVEKIT_AGENT_NAME` | `salesnest-voice` |
| `ECR_VOICE_AGENT_REPO_NAME` | Output of voice-agent ECR terraform (e.g. `salesnest-dev-voice-agent`) |
| `VOICE_AGENT_API_URL` | `http://10.0.13.84:8000` (backend EC2 private IP — from backend/ec2 terraform) |

### 5. Backend EC2 env files (optional fallback)

GitHub Actions injects LiveKit vars via `-e` on deploy. You can also add them to `/opt/salesnest/backend.env` on the server:

```bash
LIVEKIT_URL=wss://...
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
LIVEKIT_AGENT_NAME=salesnest-voice
VOICE_AGENT_INTERNAL_SECRET=...
DEEPGRAM_API_KEY=...
```

`/opt/salesnest/voice-agent.env` can stay empty if all vars come from the deploy script.

---

## Deploy flow (automatic on push to `main`)

The **Pipeline** workflow (`.github/workflows/pr-checks.yml`) on merge to `main`:

1. CI — lint, test, Docker builds (API, frontend, **voice-agent**)
2. Push images to ECR — `backend`, `frontend`, **`voice-agent`**
3. SSM deploy on **`salesnest-voice-agent`** EC2:
   - `salesnest-voice-agent` container (LiveKit worker)
4. SSM deploy on backend EC2:
   - `backend` container (port 8000) — API with LiveKit env

Manual re-deploy: **Actions → Deploy (manual)**.

---

## Verify after deploy

SSH to backend EC2 (or use SSM Session Manager):

```bash
docker ps
# Expect: salesnest-voice-agent (no public port)

docker logs salesnest-voice-agent --tail 80
# Should show worker registered with LiveKit, no auth errors

docker logs backend --tail 50 | grep -i livekit
```

**Smoke test in the app:**

1. Training Hub → start a practice call → mic connects, prospect speaks.
2. Hatch course → module assessment voice call → same behavior.

**If token mint fails (503):** API missing `LIVEKIT_*` — check GitHub secrets and backend container env.

**If call connects but no agent / intermittent “Connection failed” for some users:**
1. Confirm **2+** `salesnest-voice-agent-*` workers are online in LiveKit Cloud → Agents.
2. Check worker logs for `agent_config_failed` / `agent_config_http_error` / secret 401.
3. Single small EC2 cannot serve ~8 concurrent calls. Apply voice-agent terraform with
   `instance_count=2` and `instance_type=t3.xlarge` (see `infrastructure/.../voice-agent/ec2/README.md`).
4. Set GitHub secret `VOICE_AGENT_INSTANCE_IDS=i-xxx,i-yyy` and redeploy.
5. Worker defaults: `VOICE_AGENT_LOAD_THRESHOLD=inf`, `VOICE_AGENT_NUM_IDLE_PROCESSES=4`.
6. API calls LiveKit `CreateDispatch` on token mint; client retries 3× with redispatch.

**If agent can’t load scenario:** `VOICE_AGENT_INTERNAL_SECRET` mismatch between API and worker.

**If the bot speaks as the dealership:** Company DNA is injected as the *rep’s* company. Redeploy API after prompt/sector framing fixes; confirm role lock in agent-config system prompt.

---

## Architecture

```
Browser ──WebRTC──► LiveKit Cloud ◄──WebRTC── salesnest-voice-agent EC2
   │                                              │
   └── HTTPS ──► ALB ──► backend EC2:8000 ◄──HTTP──┘
                         (tokens, prompts, scoring)
```

No inbound port is required for the voice worker; it connects **outbound** to LiveKit and to the API on the same host.

---

## Local dev (unchanged)

```bash
# Terminal 1
cd apps/api && make dev

# Terminal 2
cd apps/voice-agent && make install && make dev

# Terminal 3
cd frontend && npm run dev
```

Use the same LiveKit project credentials in `apps/api/.env` and `apps/voice-agent/.env`.
