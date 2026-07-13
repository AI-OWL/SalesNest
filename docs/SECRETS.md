# Managing secrets

Never commit API keys, database passwords, or OAuth client secrets to GitHub.

## Local development

| What | Template (safe to commit) | Your secrets (gitignored) |
|------|---------------------------|---------------------------|
| API | `apps/api/.env.example` | `apps/api/.env` |
| Frontend | `frontend/.env.local.example` | `frontend/.env.local` |
| Cursor MCP | `.mcp.example.json` | `.mcp.json` |

**First-time setup:**

```bash
cp apps/api/.env.example apps/api/.env
cp frontend/.env.local.example frontend/.env.local
cp .mcp.example.json .mcp.json   # optional, for Cursor Supabase MCP
```

Edit the copied files with your real values. Only the `.example` files are tracked in git.

Generate a credentials encryption key for the API:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

## Production / CI (GitHub Actions)

Store secrets in the repo:

**Settings → Secrets and variables → Actions**

| Type | Examples |
|------|----------|
| **Secrets** | `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, AWS credentials |
| **Variables** | `API_PUBLIC_URL`, `NEXT_PUBLIC_SUPABASE_URL`, ECR repo names, `LIVEKIT_URL`, `LIVEKIT_AGENT_NAME` |

Deploy workflows read from `${{ secrets.* }}` and `${{ vars.* }}` — see `.github/workflows/deploy.yml`.

**LiveKit voice (production):** also set `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `VOICE_AGENT_INTERNAL_SECRET`, `DEEPGRAM_API_KEY`, and variables `LIVEKIT_URL`, `LIVEKIT_AGENT_NAME`, `ECR_VOICE_AGENT_REPO_NAME`. Full checklist: [docs/AWS_VOICE_DEPLOYMENT.md](./AWS_VOICE_DEPLOYMENT.md).

To list infra values for GitHub setup:

```bash
./infrastructure/scripts/get-github-secrets-and-vars.sh
```

## If secrets were committed before

1. **Rotate every exposed key** (Supabase, OpenAI, HubSpot, Deepgram, Resend, etc.) in each provider’s dashboard.
2. Remove secrets from tracked files (use `.example` templates with placeholders only).
3. Ensure local secret files are gitignored and untracked:
   ```bash
   git rm --cached frontend/.env.local .mcp.json 2>/dev/null || true
   ```
4. For keys already in git history, consider [GitHub secret scanning](https://docs.github.com/en/code-security/secret-scanning) or history rewrite with `git filter-repo` (coordinate with the team first).

## Quick check before push

```bash
git status   # .env and .env.local should never appear as staged
git diff --cached | grep -E 'sk-|eyJhbG|sbp_' && echo 'WARNING: possible secret in commit'
```
