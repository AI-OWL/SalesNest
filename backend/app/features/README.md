# `features/`

**Feature-based modules** — one folder per product area. Each module typically exposes a FastAPI `router` registered in `main.py`.

## How to work in a feature

1. Add or edit `routes.py` for HTTP endpoints.
2. Put business logic in `engine.py` or `service.py`.
3. Put SQLAlchemy queries in `data.py`.
4. Put Pydantic models in `dto.py` or `schemas.py`.

## Feature catalog

### Core platform

| Folder | Product area |
|--------|----------------|
| `auth/` | Login, JWT, Supabase auth integration |
| `user/` | User profile, org membership |
| `admin/` | Platform admin utilities |
| `health/` | Health checks |
| `settings/` | User/org settings |
| `navigation/` | App navigation config |
| `storage/` | File uploads |

### Sales training

| Folder | Product area |
|--------|----------------|
| `training/` | Practice sessions, scenarios, voice |
| `playground/` | Practice playground |
| `personas/` | Buyer personas |
| `scoring/` | Session scoring |
| `feedback/` | Post-session feedback |
| `recordings/` | Call recordings |
| `confidence/` | Confidence metrics |
| `skill_radar/` | Skill radar charts |
| `daily_challenge/` | Daily challenges |

### Hatch (enablement)

| Folder | Product area |
|--------|----------------|
| `hatch_courses/` | Course & module authoring |
| `hatch_learning/` | Learner experience |
| `hatch_ai/` | Hatch AI utilities |
| `hatch_admin/` | Admin Hatch setup |
| `hatch_leaderboard/` | Leaderboards |
| `hatch_placement/` | Placement calls |
| `company_dna/` | Company DNA profile |
| `hatch_admin/` | DNA → module generation enqueue |

### CRM & leads

| Folder | Product area |
|--------|----------------|
| `crm/` | CRM OAuth (HubSpot, etc.) |
| `crm_suite/` | CRM suite features |
| `leads/` | Lead research & enrichment |
| `intelligence/` | **Lead** intelligence (not workplace) |
| `deals/` | Deal debrief |

### Workplace platform (Phase 1 + 2)

| Folder | Product area |
|--------|----------------|
| **`workplace/`** | OAuth, sync, events, intelligence runs API — [README](workplace/README.md) |

Libraries: `workplace-data/`, `workplace-intelligence/`, `mcp-server/`.

### Engagement

| Folder | Product area |
|--------|----------------|
| `gamification/` | XP, streaks, achievements |
| `shop/` | Rewards shop |
| `nba/` | Next-best-action |
| `coach/` | Coaching features |

### Other

| Folder | Product area |
|--------|----------------|
| `client_compat/` | Legacy client API compatibility |
| `onboarding/` | Onboarding flows (backend support) |
| `sector/` | Industry sector config |
| `personality/` | Personality analysis |

## Naming note

`features/intelligence/` = **lead/sales intelligence** (research).  
`workplace-intelligence/` (separate repo folder) = **workplace message analysis**.

Do not confuse the two.
