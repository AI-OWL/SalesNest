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

3. Run the development server:
```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Architecture

Feature-first structure:

```
src/
├── app/              # Next.js App Router pages
├── features/         # Feature modules
│   └── {feature}/
│       ├── components/   # Feature-specific components
│       ├── hooks/        # Feature-specific hooks
│       └── api/          # API calls for this feature
├── lib/              # Shared utilities
└── types/            # TypeScript types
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
