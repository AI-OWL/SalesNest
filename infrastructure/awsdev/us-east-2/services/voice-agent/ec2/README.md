# Voice agent EC2 (`salesnest-voice-agent`)

Dedicated host for the LiveKit voice worker container (`salesnest-voice-agent`).

**Depends on:** network, security-groups (with `voice_agent_sg_id`), voice-agent ECR, backend EC2 (for private API URL).

```bash
cp backend.hcl.example backend.hcl
terraform init -backend-config=backend.hcl
terraform apply
```

Outputs `instance_id` → set as GitHub secret `VOICE_AGENT_INSTANCE_ID`.
