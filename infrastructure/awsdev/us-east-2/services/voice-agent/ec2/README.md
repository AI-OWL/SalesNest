# Voice agent EC2 fleet (`salesnest-voice-agent-N`)

Dedicated hosts for LiveKit voice workers. Multiple instances register with the
same `LIVEKIT_AGENT_NAME` so LiveKit load-balances training calls.

**Capacity guideline (concurrent voice calls):**

| Hosts × type | Comfortable concurrent calls |
|--------------|------------------------------|
| 1 × t3.small | 1 (will fail under load) |
| 2 × t3.xlarge (default) | ~8 |
| 2 × t3.2xlarge | ~12–16 |

**Depends on:** network, security-groups (`voice_agent_sg_id`), voice-agent ECR, backend EC2.

```bash
cp backend.hcl.example backend.hcl
terraform init -backend-config=backend.hcl
terraform apply
```

## After apply

1. Copy output `instance_ids_csv` into GitHub Actions secret
   `VOICE_AGENT_INSTANCE_IDS`.
2. Keep `VOICE_AGENT_INSTANCE_ID` as the first ID for backwards compatibility.
3. Redeploy voice-agent (Actions → Deploy, or push to `main`) so both hosts run
   the latest image with `VOICE_AGENT_LOAD_THRESHOLD=inf` and idle process pool.

## Verify in LiveKit Cloud

Agents → `salesnest-voice` should show **2 workers online**. Start 2–3 practice
calls at once; both should join within a few seconds.
