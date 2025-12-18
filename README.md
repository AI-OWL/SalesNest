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
- Deployed on **Vercel**

### Backend
- FastAPI (Python 3.11+)
- SQLAlchemy ORM
- Supabase PostgreSQL
- OpenAI Realtime API (voice)
- Deployed on **Render**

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
- Supabase account
- OpenAI API key

### Local Development

1. **Install dependencies:**
```bash
npm run install:all
npm run install:backend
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
# Frontend (localhost:3000)
npm run dev:frontend

# Backend (localhost:8000)
npm run dev:backend

# Or run both together (from repo root)
npm run dev
```

## Production Deployment

### Vercel (Frontend)

Environment variables:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com
NEXT_PUBLIC_WS_URL=wss://your-backend.onrender.com
```

### Render (Backend)

Environment variables:
```
DATABASE_URL=postgresql://...
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
OPENAI_API_KEY=sk-...
CREDENTIALS_ENCRYPTION_KEY=...
FRONTEND_URL=https://your-frontend.vercel.app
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

## License

Proprietary - All rights reserved.
