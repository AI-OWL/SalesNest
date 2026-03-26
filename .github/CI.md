# Continuous Integration (CI)

## What runs on every PR

The **Pipeline** workflow (`.github/workflows/pr-checks.yml`) runs on:

- **Pull requests** targeting `main` or `develop` (opened, updated, reopened)
- **Pushes** to `main` or `develop` (including after merge), so `main` stays verified

Quality gates (must pass before merge if branch protection is configured):

| Job | Purpose |
|-----|---------|
| Frontend Lint | `next lint` |
| Frontend Build | `next build` (production compile + typecheck) |
| Backend Lint | `black --check`, `isort --check-only` |
| Backend Test | `pytest` + import smoke checks |
| Docker Backend / Frontend | Images build (parity with deploy) |
| Terraform Validate | `terraform validate` on selected stacks |
| **CI — all checks passed** | Fails the workflow if any job above failed |

Deployment to AWS (ECR + EC2) runs **only** on `push` to `main`, and **only after** the aggregate CI job succeeds.

## Required: branch protection (merge gating)

GitHub does not enforce “all jobs green” unless you configure it.

1. Repo **Settings → Branches → Branch protection rules**
2. Add or edit the rule for `main` (and `develop` if you use it the same way)
3. Enable:
   - **Require a pull request before merging** (optional but recommended)
   - **Require status checks to pass before merging**
   - Under status checks, search for and add:
     - **`CI — all checks passed`** (recommended single gate), **or**
     - Each job name you want required individually (`Frontend Lint`, `Frontend Build`, …)
4. Optionally: **Require branches to be up to date before merging**

Without step 3, merges are allowed even when CI fails.

## Local checks (run before opening a PR)

From repo root (matches CI closely):

```bash
./ci-check.sh
```

Or manually:

```bash
# Frontend
cd frontend && rm -rf .next && npm ci && npm run lint -- --max-warnings 9999 && npm run build

# Backend
cd backend && pip install -r requirements.txt black isort pytest && \
  black --check . && isort --check-only . && pytest
```

## Deprecated workflows

`build-check.yml` was removed to avoid duplicate, inconsistent runs (Node 18 vs 20, loose test rules). Use **Pipeline** only.
