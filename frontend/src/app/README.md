# `app/`

Next.js **App Router** — file-based routing.

## Layout

| Path pattern | Meaning |
|--------------|---------|
| `layout.tsx` | Shared layout for a route segment |
| `page.tsx` | Page UI for a URL |
| `loading.tsx` / `error.tsx` | Route-level loading and error UI |

## Conventions

- Keep `page.tsx` thin: import composed UI from `features/` and `components/`.
- Auth-gated routes use middleware or layout checks (see `lib/` auth helpers).
- API routes under `app/api/` are rare — prefer calling the Python backend directly from the client.

## Major route areas

| Segment | Product |
|---------|---------|
| `(dashboard)/` | Main authenticated app |
| `admin/` | Platform admin |
| `auth/` | Login / callback |
| Hatch & training routes | Under dashboard segments — match `features/hatch`, `features/training` |
