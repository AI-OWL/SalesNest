# SalesNest

AI-powered sales training platform that simulates real prospect conversations using dynamic buyer personas.

## Overview

SalesNest helps sales teams practice realistic conversations with AI-powered buyer personas based on industry, DISC personality types, demographics, and objection patterns. The platform provides real-time coaching and performance analytics to improve sales skills.

## Tech Stack

### Frontend
- Next.js 14 (App Router)
- TypeScript
- TailwindCSS
- Supabase (Auth + Database)
- Deployed on Vercel

### Backend
- FastAPI (Python)
- Feature-based architecture
- Deployed on Render

## Project Structure

```
├── frontend/          # Next.js application
├── backend/           # FastAPI application
└── package.json       # Root workspace config
```

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.11+
- npm or yarn

### Installation

1. Install all dependencies:
```bash
npm run install:all
```

2. Set up environment variables:
```bash
# Frontend
cp frontend/.env.local.example frontend/.env.local

# Backend
cp backend/.env.example backend/.env
```

3. Run development servers:
```bash
# Frontend (localhost:3000)
npm run dev:frontend

# Backend (localhost:8000)
npm run dev:backend
```

## Development

See individual README files in `/frontend` and `/backend` for detailed setup instructions.
