# SalesNest UX Audit

## 1. Router
Next.js 14 App Router — all pages under `frontend/src/app/`, using `page.tsx` convention.

## 2. State Management
- **Zustand**: `useAuthStore` (auth, user, role, token), `useGamificationStore` (XP, streak, level, achievements, leaderboard), `voiceSessionStore` (voice call state)
- **React Query** (`@tanstack/react-query`): data fetching throughout; `authFetch` + `api.get/post` wrappers

## 3. XP / Streak / Session Data
- **XP field**: `UserGamification.xp_total` (DB) | `summary.xp_total` (frontend store)
- **Streak**: `summary.streak_current` from gamification store
- **Sessions**: fetched via `GET /api/training/sessions`
- **Gamification summary**: `GET /api/gamification/me` — refreshed after login and call completion

## 4. CSS / Theming
- **Framework**: Tailwind CSS 4 + shadcn/ui
- **Existing SN variables** in `globals.css`:
  - `--sn-bg-deep`, `--sn-bg-card`, `--sn-bg-elevated`, `--sn-bg-hover`
  - `--sn-red`, `--sn-red-hover`, `--sn-red-soft`
  - `--sn-gold`, `--sn-gold-soft`, `--sn-gold-border`
  - `--sn-green`, `--sn-green-soft`, `--sn-blue`, `--sn-blue-soft`
  - `--sn-purple`, `--sn-pink` and soft variants
  - `--sn-text-1`, `--sn-text-2`, `--sn-text-3`
  - `--sn-border`, `--sn-border-md`
- **Missing** (to add): `--r-sm/md/lg/xl/pill`, `--t-fast/base/slow`, `--ease`, `--ease-spring`
- **Theme toggle**: `next-themes`, `defaultTheme: dark`

## 5. Component Library
- shadcn/ui: `button`, `input`, `dialog`, `select`, `tabs`, `badge`, `card`, `skeleton`, `progress`, etc.
- Custom: `AppShell`, `Sidebar`, `ThemeToggle`, `SalesNestLogo`, skeleton components

## 6. Animation Setup
- **Framer Motion** — installed, used in shop page, leaderboard, etc.
- **CSS keyframes** in globals.css: `pageFadeIn`, `skeletonPulse`, `tooltipIn`, `snSkeleton`, `effectPulse`, `xpFloat`, `coinPop`, `pageEnter`

## 7. Icon Library
- **Lucide React** — exclusively used throughout

## 8. Current Data Bugs
1. Session duration shows "0m 0s" when `duration_seconds` is 0 or null
2. Score shows "0%" for unscored sessions (should show "—" or "Unscored")
3. "AI Persona" used as fallback persona name (should be blank/"AI Practice")
4. Dashboard avg score includes null scores
5. Leaderboard avg score includes 0-score sessions

## 9. Page Inventory
| Page | Path | Data Source |
|------|------|-------------|
| Dashboard | `/home` | gamificationStore + `/api/training/sessions?limit=3` |
| Sessions | `/sessions` | `/api/training/sessions` |
| Training Hub | `/training` | static |
| Leaderboard | `/leaderboard` | gamificationStore + `/api/gamification/leaderboard` |
| Daily Challenge | `/daily-challenge` | `/api/daily-challenge/today` |
| Skill Radar | `/analytics/skills` | `/api/analytics/skill-radar` |
| Certifications | `/certifications` | `/api/certifications/tracks` |
| Power-Up Shop | `/shop` | `/api/shop/catalog` |
| Settings | `/settings` | various `/api/settings/*` |
| Notifications | `/notifications` | `/api/notifications` |
| AI Practice | `/ai-practice` | `/api/ai-practice/*` |
