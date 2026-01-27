# CLAUDE.md — SalesNest Root

This file provides guidance to Claude Code when working on the SalesNest monorepo.

## Project Structure

```
SalesNest/
├── frontend/          # Next.js 14 (App Router, TypeScript, Tailwind, Zustand)
├── backend/           # FastAPI (Python, SQLAlchemy, Supabase PostgreSQL)
├── docs/plans/        # Feature implementation plans
└── CLAUDE.md          # This file (root conventions)
```

See `frontend/CLAUDE.md` and `backend/CLAUDE.md` for stack-specific guidance.

## General Principles

- **Read before writing.** Never propose changes to code you haven't read. Understand existing patterns before modifying.
- **Minimal changes.** Only change what is necessary. Don't refactor surrounding code, add comments to code you didn't write, or "improve" unrelated files.
- **Follow existing patterns.** If the codebase does it one way, do it the same way. Consistency beats novelty.
- **No over-engineering.** Don't add abstractions, feature flags, or config for things that aren't needed yet.
- **500-line component limit.** If a component or module exceeds ~500 lines, split it. This applies to both frontend components and backend route/service files.

## Git & Branch Strategy

- Main branch: `main`
- Development branch: `develop`
- Feature branches: `feature/<feature-name>` off `develop`
- Never force push to `main` or `develop`
- Commits should be atomic and describe the "why"

## Environment

- Frontend runs on `localhost:3000` (Next.js)
- Backend runs on `localhost:8000` (FastAPI/Uvicorn)
- Database: Supabase PostgreSQL (with local dev mode fallback)
- Auth: Supabase JWT tokens
- Payments: Stripe (webhook-based)

## Cross-Stack Conventions

### API Contract
- All backend routes are prefixed with `/api/`
- Auth: `Authorization: Bearer <token>` header on all protected routes
- Request/response bodies: JSON
- Error format: `{ "detail": "error message" }` with appropriate HTTP status codes
- Pagination: `page` and `per_page` query parameters
- Streaming: SSE with `data: {json}\n\n` format for long-running operations

### Naming
- Database tables: `snake_case` plural (e.g., `team_invitations`)
- API routes: `kebab-case` (e.g., `/api/hatch/admin/company-dna`)
- Frontend routes: `kebab-case` (e.g., `/hatch/admin/company-dna`)
- TypeScript types/interfaces: `PascalCase` (e.g., `CompanyDna`)
- Python models: `PascalCase` (e.g., `CompanyDna`)
- Python functions/variables: `snake_case`
- TypeScript functions/variables: `camelCase`

### IDs
- All primary keys are UUIDs (`uuid.uuid4`)
- Foreign keys reference UUID columns
- User ID comes from Supabase JWT `sub` claim

### Timestamps
- All tables include `created_at` and `updated_at` with `timezone=True`
- Use `datetime.utcnow` for defaults (SQLAlchemy side)
- Use `func.now()` for server defaults (DB side)
