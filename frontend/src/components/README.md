# `components/`

**Shared UI** used by multiple features — not tied to one domain.

| Subfolder | Purpose |
|-----------|---------|
| `ui/` | Design-system primitives (buttons, dialogs, forms) — often shadcn-based |
| `layout/` | App shell, sidebar, header, page chrome |
| Other top-level files | Cross-cutting widgets (e.g. loaders, empty states) |

## Rules

- If a component is only used by one feature, move it to `features/{name}/components/`.
- No direct `fetch` to backend here — pass data via props from pages/features.
