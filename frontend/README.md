# SalesNest Frontend

Next.js 14 frontend with TypeScript, TailwindCSS, and Supabase.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
cp .env.local.example .env.local
# Edit .env.local with your configuration
```

### Local dev without Supabase (local auth mode)

If you want to run the UI **without Supabase configured**, set:

```env
NEXT_PUBLIC_AUTH_MODE=local
NEXT_PUBLIC_API_URL=http://localhost:8000
```

This uses the built-in dev user/session and skips Supabase auth. (Supabase env vars are not required in this mode.)

### Supabase-backed auth mode (recommended)

Add these to `frontend/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

3. Run the development server:
```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Architecture

Feature-first structure:

See **[STRUCTURE.md](STRUCTURE.md)** and **[src/features/README.md](src/features/README.md)** for the full map. Each feature folder includes a **`README.md`**.

```
src/
├── app/              # Next.js App Router pages
├── features/         # Feature modules (api.ts, types.ts, components/)
├── components/       # Shared UI (ui/, layout/)
├── lib/              # Shared utilities
└── types/            # Global TypeScript types
```

## Key Technologies

- **Next.js 14**: React framework with App Router
- **TypeScript**: Type safety
- **TailwindCSS**: Utility-first CSS
- **Supabase**: Authentication and database

## Building for Production

```bash
npm run build
npm start
```
