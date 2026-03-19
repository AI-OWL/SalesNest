# SalesNest — Feature Audit
*Generated: 2026-03-18*

---

## 1. Exact Color Tokens

CSS variables live in `frontend/src/app/globals.css` (HSL format, dark theme is default):

| Token | Dark Value | Semantic |
|---|---|---|
| `--background` | `221 26% 8%` | Deep navy page bg |
| `--card` | `222 26% 11%` | Card surface |
| `--popover` | `222 26% 11%` | Popover bg |
| `--primary` | `0 72% 51%` | Red accent (#E53935) |
| `--primary-hover` | `0 72% 42%` | Red hover (#C62828) |
| `--secondary` | `222 18% 18%` | Secondary surfaces |
| `--muted` | `222 18% 16%` | Muted bg |
| `--muted-foreground` | `220 13% 60%` | De-emphasised text |
| `--border` | `220 13% 18%` | Default border |
| `--foreground` | `210 40% 96%` | Primary text |
| `--sn-gold` | `#F59E0B` | Amber / gold rank |
| `--sn-green` | `#22C55E` | Positive / gain |
| `--sn-blue` | `#3B82F6` | Info / neutral |

Additional SalesNest design-system tokens added in this sprint (in `globals.css`):
```css
--sn-bg-deep: #0D0F1A; --sn-bg-card: #141624; --sn-bg-elevated: #1C1F33;
--sn-bg-hover: #232640; --sn-bg-active: #2A2E50;
--sn-red: #E53935; --sn-red-hover: #C62828;
--sn-text-1: #F1F3F9; --sn-text-2: #8B90A7; --sn-text-3: #555B75;
--sn-border: rgba(255,255,255,0.07); --sn-border-md: rgba(255,255,255,0.12);
```

---

## 2. Typography

- **Font family**: `Inter` (via `next/font/google`)
- **Size scale**: Tailwind defaults (`text-xs` → `text-4xl`)
- **Weight conventions**: Regular (400) body, Medium (500) labels, Semibold (600) headings, Bold (700) display numbers
- **Line height**: default Tailwind (`leading-normal`, `leading-tight` for headings)

---

## 3. Component Library

- **Base**: Radix UI primitives (`@radix-ui/react-*`)
- **Wrapper**: shadcn/ui pattern (local `components/ui/`)
- **Installed**: Avatar, Checkbox, Dialog, Label, Progress, Select, Slot, Tabs
- **Custom components**: `Button`, `Card`, `Input`, `Badge`, `Skeleton` under `src/components/ui/`
- **Toast**: custom implementation (search `toast` in components/ui)
- **Tooltip**: Radix `Tooltip` via shadcn wrapper

---

## 4. Icon Set

**Lucide React** — `lucide-react ^0.552.0` (only package, no Heroicons or React Icons)

---

## 5. Router

**Next.js 14 App Router** — `app/` directory, `page.tsx`, `layout.tsx`, `loading.tsx` pattern.  
Search params via `useSearchParams()`, navigation via `useRouter()` from `next/navigation`.

---

## 6. Auth Pattern

**Supabase** — `@supabase/supabase-js ^2.78.0`  
- Client: `createBrowserClient` / `createServerClient` from `@supabase/ssr`  
- Store: `src/store/authStore.ts` (Zustand) — `useAuthStore` exposes `session`, `user`, `profile`  
- Token inject: `src/lib/api/authFetch.ts` — all API calls use `authFetch(url, options)`  
- Backend verify: `app.features.auth.routes.get_current_user` (FastAPI Depends)

---

## 7. API Pattern

**React Query v5** (`@tanstack/react-query ^5.90.21`) + custom `authFetch` wrapper  
- Base URL: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`)  
- All mutations: `useMutation`, all queries: `useQuery` / `useInfiniteQuery`  
- Query client in `src/providers/Providers.tsx`

---

## 8. State Management

**Zustand ^5.0.8**  
Stores: `useAuthStore`, `voiceSessionStore`, `useGamificationStore`

---

## 9. WebSocket Setup

**Native WebSocket** (no Socket.IO)  
- Voice pipeline: `ws://localhost:8000/api/voice/agent/ws/{session_id}`  
- Protocol: JSON messages `{type, payload}` + raw PCM binary frames  
- Frontend: `src/store/voiceSessionStore.ts` manages WS lifecycle  
- Backend: FastAPI `WebSocket` in `backend/voice/compat_router.py`  

> **Note**: Features using "Socket.IO events" in the spec must be adapted to use native WebSocket with JSON message types.

---

## 10. Database

**PostgreSQL via Supabase** (Row-Level Security on most tables)  
ORM: **SQLAlchemy ^2.0** with `psycopg2-binary`  
Models in `backend/app/models/` — one file per table  
Migrations: raw SQL scripts in `backend/migrations/`

---

## 11. Email Provider

**Resend** (`resend>=2.0.0`)  
Usage: `import resend` in backend task files  
Key in: `settings.RESEND_API_KEY`

---

## 12. Existing Voice Pipeline

```
Client (PCM 24kHz) → WebSocket /api/voice/agent/ws/{session_id}
  → VAD (Silero): backend/voice/core/vad_engine.py
  → STT: backend/voice/core/stt_client.py  (Deepgram / Whisper)
  → LLM: backend/voice/core/llm_client.py  (OpenAI GPT-4o)
  → TTS: backend/voice/core/tts_engine.py  (OpenAI TTS / Eleven Labs)
  → Audio out: backend/voice/core/audio_output.py
  → Post-call: voice_persona_bridge.py → persist_voice_transcript_to_db()
     → scoring/engine.py → gamification/engine.py
```

Persona OCEAN mapping: `backend/voice/persona/ocean_mapper.py`  
Prompt builder: `backend/voice/persona/prompt_builder.py`  
Utterance classifier: `backend/voice/intelligence/utterance_classifier.py`

---

## Feature Implementation Status

| Feature | Status | Notes |
|---|---|---|
| F1 Emotion Heatmap | 🟡 Backend stub + Frontend | No SpeechBrain; use heuristic + OpenAI |
| F2 Voice Mirror | 🟡 Frontend page + DB model | |
| F3 Difficulty Progression | 🟡 Backend engine + Frontend badge | |
| F4 Battle Mode | 🔴 Week 3 | Requires WS rooms |
| F5 Daily Challenge | 🟡 Backend Celery + Frontend | |
| F6 Skill Radar | 🟡 DB model + API + Frontend | Uses Recharts RadarChart |
| F7 AI Coach Chat | 🟡 Backend + Frontend | GPT-4o streaming |
| F8 Power-Up Shop | 🟡 Backend + Frontend | |
| F9 Certifications | 🟡 Backend + Frontend | |
| F10 Command Palette | 🟢 Frontend only | Quick win — Day 1 |
| F11 Weekly Digest | 🔴 Week 4 | Celery beat + email template |
| F12 Voice Mirror Page | 🟡 Alias of F2 | |

> Legend: 🟢 Complete, 🟡 In Progress (this sprint), 🔴 Scheduled

---

## Key Constraints for Implementation

1. **No Chart.js** — use **Recharts** (already installed) for all charts
2. **No Socket.IO** — use native WebSocket JSON protocol
3. **No kbar/cmdk** — build Command Palette from scratch with Framer Motion
4. **No SpeechBrain** (heavy ML dependency) — use OpenAI Whisper + heuristic emotion scoring for F1
5. **No Fuse.js** — simple substring + score-based fuzzy search inline
6. Recharts `RadarChart` for F6 skill spider
7. Recharts `LineChart` for F1 emotion heatmap (replays) and F2 voice mirror
8. Framer Motion already installed — use for all animation needs
