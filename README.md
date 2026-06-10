# SalesNest

AI-powered sales training platform that simulates real prospect conversations using dynamic buyer personas.

## Overview

SalesNest helps sales teams practice realistic conversations with AI-powered buyer personas based on industry, DISC personality types, demographics, and objection patterns. The platform provides real-time voice training with AI personas, lead research/enrichment, CRM integrations, and performance analytics.

## Tech Stack

### Frontend
- Next.js 14 (App Router)
- TypeScript
- TailwindCSS
- Zustand (state management)
- Supabase Auth
- Deployed on **AWS** (EC2 + ECR)

### Backend
- FastAPI (Python 3.11+)
- SQLAlchemy ORM
- Supabase PostgreSQL
- OpenAI Realtime API (voice)
- Deployed on **AWS** (EC2 + ECR)

### Database
- Supabase PostgreSQL
- Row Level Security (RLS)

## Project Structure

```
├── frontend/                 # Next.js application
│   ├── src/
│   │   ├── app/             # App router pages
│   │   ├── components/      # Reusable UI components
│   │   ├── features/        # Feature modules (leads, training, crm, personas)
│   │   ├── store/           # Zustand stores
│   │   ├── lib/             # Utilities (audio, supabase client)
│   │   └── types/           # TypeScript types
│   └── ...
├── backend/                  # FastAPI application
│   ├── app/
│   │   ├── features/        # Feature modules
│   │   │   ├── auth/        # Supabase JWT auth
│   │   │   ├── training/    # Training sessions
│   │   │   ├── personas/    # Buyer personas
│   │   │   ├── scoring/     # AI scoring engine
│   │   │   ├── intelligence/# Lead research & enrichment
│   │   │   └── crm/         # CRM integrations (HubSpot, Salesforce, Follow Up Boss)
│   │   ├── models/          # SQLAlchemy models
│   │   └── ...
│   ├── main.py              # FastAPI entry point
│   └── requirements.txt
└── package.json             # Root workspace config
```

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.11+
- Git
- Supabase account
- OpenAI API key

### Cloning the Repository

```bash
git clone <repository-url>
cd SalesNest
```

### Local Development Setup

1. **Install dependencies:**

```bash
# Install frontend dependencies
cd frontend
npm install

# Install backend dependencies
cd ../backend
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
python3 -m pip install -r requirements.txt
```

2. **Set up environment variables:**

Frontend (`frontend/.env.local`):
```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

Backend (`backend/.env`):
```env
# Database
DATABASE_URL=postgresql://...
SUPABASE_URL=your-supabase-url
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# AI
OPENAI_API_KEY=your-openai-key

# CRM (optional)
CREDENTIALS_ENCRYPTION_KEY=your-fernet-key
HUBSPOT_CLIENT_ID=...
HUBSPOT_CLIENT_SECRET=...
SALESFORCE_CLIENT_ID=...
SALESFORCE_CLIENT_SECRET=...

# CORS
FRONTEND_URL=http://localhost:3000
```

3. **Run development servers:**

```bash
# From project root, run both servers:
npm run dev

# Or run separately:
# Frontend (localhost:3000)
cd frontend
npm run dev

# Backend (localhost:8000) - in a separate terminal
cd backend
source venv/bin/activate
uvicorn main:app --reload
```

## Developer Workflow

### Before Pushing Code

**Always run CI checks locally before pushing to ensure builds pass:**

1. **Run the CI check script** (validates frontend build and backend code quality):

```bash
# From project root
./ci-check.sh
```

This script will:
- Validate frontend build
- Check backend code formatting (Black)
- Check backend import sorting (isort)
- Verify application imports

2. **If formatting issues are found, fix them:**

```bash
# Auto-format backend code
cd backend
python3 -m black .
python3 -m isort .
```

3. **Verify frontend build manually (optional):**

```bash
cd frontend
npm run build
```

### Pre-Push Checklist

Before pushing your code, ensure:

- [ ] All local changes are committed
- [ ] `./ci-check.sh` passes successfully
- [ ] Frontend builds without errors (`npm run build` in `frontend/`)
- [ ] Backend code is properly formatted (`python3 -m black .` and `python3 -m isort .`)
- [ ] No TypeScript/ESLint errors in frontend
- [ ] Application imports successfully

### Recommended Workflow

```bash
# 1. Make your changes
# ... edit files ...

# 2. Stage your changes
git add .

# 3. Run CI checks BEFORE committing
./ci-check.sh

# 4. If checks pass, commit
git commit -m "Your commit message"

# 5. Push to GitHub
git push

# 6. GitHub Actions CI will run automatically
# Check results in GitHub → Actions tab or PR status
```

### CI/CD Pipeline

GitHub Actions runs the **Pipeline** workflow (`.github/workflows/pr-checks.yml`):

| When | What runs |
|------|-----------|
| **Pull requests** to `main` / `develop` | Full CI (lint, build, tests, Docker, Terraform validate) — **this must pass before merge** if branch protection is enabled |
| **Push** to `main` / `develop` | Same CI; on `main` only, deploy runs **after** CI succeeds |

**Merge gating (recommended):** In GitHub → **Settings → Branches**, require the status check **`CI — all checks passed`**. See [`.github/CI.md`](.github/CI.md) for the full checklist and local commands.

Manual deploy without a code push: **Deploy (manual)** workflow (`.github/workflows/deploy.yml`).

## Production Deployment

### AWS (Frontend & Backend)

On **push to `main`**, the Pipeline builds Docker images, pushes to ECR, and deploys to EC2 via SSM **only after** all CI jobs succeed. For a one-off redeploy, use the manual workflow above.

**Frontend** (e.g. in your ALB/EC2 env or build-time):
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
NEXT_PUBLIC_API_URL=https://your-backend-api.example.com
NEXT_PUBLIC_WS_URL=wss://your-backend-api.example.com
```

**Backend** (e.g. EC2/ECS env):
```
DATABASE_URL=postgresql://...
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
OPENAI_API_KEY=sk-...
CREDENTIALS_ENCRYPTION_KEY=...
FRONTEND_URL=https://your-frontend.example.com
```

### Supabase

Required tables (run migrations in SQL Editor):
- `profiles` - User profiles
- `organizations` - Multi-tenant organizations
- `personas` - AI buyer personas
- `training_sessions` - Training session records
- `leads` - Sales leads
- `scouting_reports` - Lead research reports
- `research_cache` - Research caching
- `crm_connections` - CRM integration credentials
- `personality_profiles` - Personality analysis results (see `backend/sql/create_personality_profiles.sql`)

## Features

### Voice Training
Real-time voice conversations with AI buyer personas using OpenAI's Realtime API. Personas are based on DISC personality types with industry-specific backgrounds.

### Lead Intelligence
- Import leads from CRMs (HubSpot, Salesforce, Follow Up Boss)
- AI-powered lead research and enrichment
- Scouting reports with personalized talking points

### CRM Integrations
- **Follow Up Boss**: API key authentication
- **HubSpot**: OAuth 2.0
- **Salesforce**: OAuth 2.0

### AI Scoring
Post-session analysis scoring:
- Tonality
- Pacing
- Objection handling
- Talk/listen ratio

## Authentication

Uses Supabase Auth with JWT tokens. All API routes are protected - tokens are verified against Supabase on each request.

### Google SSO: “Continue to …supabase.co”

Google’s account picker shows the **OAuth redirect host** that Supabase uses for the token exchange (`https://<project-ref>.supabase.co/auth/v1/callback`). Your app’s `redirectTo` (`/auth/callback` on SalesNest) runs **after** that step, so changing only frontend copy cannot replace that hostname.

To show your own domain (e.g. `api.salesnest.org`):

1. **Supabase custom domain** (paid add-on; use a **subdomain**, not the apex). Supabase documents this for OAuth branding: [Custom domains](https://supabase.com/docs/guides/platform/custom-domains). Alternatively, a **vanity subdomain** on `*.supabase.co` improves the string but still shows `supabase.co`.
2. **Before activating** the custom domain, in [Google Cloud Console](https://console.cloud.google.com/) → your OAuth client → **Authorized redirect URIs**, add  
   `https://<your-supabase-custom-host>/auth/v1/callback`  
   alongside the existing `https://<project-ref>.supabase.co/auth/v1/callback`.
3. After activation, set **`NEXT_PUBLIC_SUPABASE_URL`** (and backend **`SUPABASE_URL`**) to `https://<your-supabase-custom-host>` so the browser talks to Auth on the branded host. Keys stay the same.
4. In Supabase Dashboard → **Authentication** → **URL configuration**, keep **Site URL** and redirect URLs aligned with your real app origin (e.g. `https://salesnest.org`).

Google’s **OAuth consent screen** (app name, logo, authorized domains) is configured separately in Google Cloud and affects branding in addition to the redirect host.

## License

Proprietary - All rights reserved.
