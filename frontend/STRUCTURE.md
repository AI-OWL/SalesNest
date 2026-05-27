# Frontend structure guide

Next.js App Router app. Product code lives under `src/` using **features** (domain logic) and **app** (routes/pages).

## Top-level layout

```
frontend/src/
├── app/              # Routes, layouts, page components (Next.js App Router)
├── features/         # Domain modules: API clients, hooks, types, UI sections
├── components/       # Shared UI (design system, layout shells)
├── lib/              # Utilities (api client, auth helpers)
├── hooks/            # Shared React hooks
├── contexts/         # React context providers
├── types/            # Global TypeScript types
└── config/           # App configuration constants
```

## Conventions

| Layer | Responsibility |
|-------|----------------|
| `app/**/page.tsx` | Route entry — compose feature components |
| `features/{name}/` | API + types + feature-specific components |
| `components/ui/` | shadcn-style primitives (Button, Dialog, …) |
| `components/layout/` | Shell, sidebar, nav |

## Workplace feature

`features/workplace/` — OAuth UI, integrations, intelligence HITL panel on Company DNA.

## Related docs

- [src/README.md](src/README.md)
- [src/features/README.md](src/features/README.md)
- [src/app/README.md](src/app/README.md)
