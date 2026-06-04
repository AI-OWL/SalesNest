# infrastructure/

**Cloud and deployment** — how SalesNest runs on AWS (and related accounts).

## In simple words

- Terraform modules for networks, ECS/EC2, IAM, GitHub OIDC  
- Environment-specific folders (e.g. `awsdev/`)  
- Not application business logic  

## Typical layout here

```text
infrastructure/
  awsdev/          # dev account resources
  ...              # staging/prod as you add them
```

## Related

- Deploy workflows: [`.github/workflows/`](../.github/workflows/)  
- Docker images: API from `apps/api/`, web from `frontend/`  

## Who works here

Platform / DevOps — separate from `apps/ingestion-worker` application code.
