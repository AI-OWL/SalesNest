# `features/`

**Domain modules** — each folder owns API calls, types, and feature-specific UI for one product area.

## Pattern

```
features/{name}/
├── api.ts          # fetch wrappers → backend /api/...
├── types.ts        # TypeScript interfaces
├── components/     # (optional) feature-only UI
└── README.md       # (optional) feature notes
```

Pages in `app/` should import from here, not duplicate fetch logic.

## Feature index

### Platform

| Folder | Purpose |
|--------|---------|
| `auth/` | Login, session |
| `admin/` | Admin dashboards |
| `settings/` | User settings |
| `navigation/` | Nav config |
| `onboarding/` | Onboarding flows |

### Training & practice

| Folder | Purpose |
|--------|---------|
| `training/` | Practice sessions |
| `playground/` | Playground |
| `personas/` | Personas |
| `scoring/` | Scores |
| `feedback/` | Feedback |
| `recordings/` | Recordings |
| `confidence/` | Confidence |
| `skill-radar/` | Skill radar |
| `daily-challenge/` | Daily challenge |

### Hatch

| Folder | Purpose |
|--------|---------|
| `hatch/` | Hatch learner & admin UI |
| `company-dna/` | Company DNA editor + workplace insights review |
| `hatch-admin/` | Hatch admin |

### CRM & leads

| Folder | Purpose |
|--------|---------|
| `crm/` | CRM integrations |
| `leads/` | Lead research |
| `intelligence/` | **Lead** intelligence UI |
| `deals/` | Deal debrief |

### Workplace

| Folder | Purpose |
|--------|---------|
| **`workplace/`** | Integrations, sync, intelligence HITL — [README](workplace/README.md) |

### Engagement

| Folder | Purpose |
|--------|---------|
| `gamification/` | XP, achievements |
| `shop/` | Shop |
| `nba/` | Next best action |
| `coach/` | Coach |

### Other

| Folder | Purpose |
|--------|---------|
| `client-compat/` | Legacy API shims |
| `sector/` | Sector config |
| `personality/` | Personality |

## Note

`features/intelligence/` = lead research UI.  
`features/workplace/` = Slack/Gmail/Teams workplace platform.
