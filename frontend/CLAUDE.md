# CLAUDE.md — SalesNest Frontend

This file provides guidance to Claude Code when working on the SalesNest frontend.

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript (strict)
- **Styling:** Tailwind CSS with CSS custom properties (design tokens)
- **UI Primitives:** Radix UI (wrapped in `src/components/ui/`)
- **State Management:** Zustand
- **Animations:** Framer Motion
- **Charts:** Recharts
- **Icons:** Lucide React
- **Payments:** Stripe (`@stripe/stripe-js`)

## Directory Structure

```
src/
├── app/                    # Next.js App Router pages & layouts
│   ├── (route)/
│   │   ├── page.tsx        # Page component
│   │   ├── layout.tsx      # Optional route layout
│   │   └── components/     # Route-specific components (if small/local)
│   └── api/                # Next.js API routes (Stripe webhooks, etc.)
├── components/             # Shared UI components (buttons, inputs, cards)
│   └── ui/                 # Radix UI primitive wrappers
├── features/               # Feature modules (self-contained domains)
│   └── [feature]/
│       ├── components/     # Feature-specific components
│       │   └── index.ts    # Barrel export
│       ├── api/            # Feature API client functions
│       │   └── index.ts
│       ├── hooks/          # Feature-specific hooks (if needed)
│       └── types/          # Feature-specific types (if needed)
├── store/                  # Zustand stores (one per domain)
├── lib/                    # Utilities, API clients, helpers
│   ├── supabase/           # Supabase client setup
│   └── api/                # Auth-aware fetch wrapper (authFetch)
├── types/                  # Shared TypeScript types
└── config/                 # App configuration (Stripe plans, etc.)
```

## Component Architecture

### Rules

1. **Max 500 lines per component file.** If a component exceeds this, split it into sub-components in the same directory.
2. **One component per file.** Exception: small helper components used only within that file (e.g., a `ReviewRow` inside a review page).
3. **Named exports only.** Use `export function ComponentName()` — no default exports except for Next.js pages.
4. **Props interface required.** Every component with props must define a `[ComponentName]Props` interface.
5. **No business logic in components.** Components render UI and call store actions or API functions. Business logic lives in stores or `features/*/api/`.

### Component Template

```tsx
'use client';

import { useState } from 'react';

interface MyComponentProps {
  title: string;
  onAction: () => void;
  variant?: 'default' | 'compact';
  className?: string;
}

export function MyComponent({
  title,
  onAction,
  variant = 'default',
  className,
}: MyComponentProps) {
  const [loading, setLoading] = useState(false);

  return (
    <div className={cn('base-styles', className)}>
      {/* UI here */}
    </div>
  );
}
```

### State Patterns in Components

- **Loading states:** Show spinner or skeleton, never blank screen
- **Error states:** Show error message with optional retry action
- **Empty states:** Show helpful message with CTA when data is empty
- **Pattern:**
  ```tsx
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorDisplay message={error} onRetry={retry} />;
  if (items.length === 0) return <EmptyState message="No items yet" />;
  return <ItemList items={items} />;
  ```

### Radix UI Wrapping Pattern

Radix primitives live in `src/components/ui/` and use `forwardRef` + `cn()` for className merging:

```tsx
const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn('peer h-4 w-4 rounded-sm border ...', className)}
    {...props}
  >
    <CheckboxPrimitive.Indicator>
      <Check className="h-3 w-3" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;
```

Use `class-variance-authority` (CVA) for components with variants:

```tsx
const buttonVariants = cva('inline-flex items-center ...', {
  variants: {
    variant: { default: '...', outline: '...', gradient: '...' },
    size: { default: 'h-10 px-5', sm: 'h-8 px-3', lg: 'h-12 px-8' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
```

## Global Style Tokens (Tailwind CSS)

### Design Token System

All colors use HSL CSS custom properties defined in `src/app/globals.css`. **Never use raw hex/rgb values in components.** Always reference the token system through Tailwind classes.

### Available Color Tokens

| Token | Usage | Tailwind Class |
|-------|-------|---------------|
| `background` | Page backgrounds | `bg-background` |
| `foreground` | Primary text | `text-foreground` |
| `card` / `card-foreground` | Card surfaces | `bg-card text-card-foreground` |
| `primary` / `primary-foreground` | Brand purple, CTAs | `bg-primary text-primary-foreground` |
| `primary-hover` | Primary hover state | `hover:bg-primary-hover` |
| `secondary` / `secondary-foreground` | Coral accents | `bg-secondary text-secondary-foreground` |
| `accent` / `accent-foreground` | Teal — improvement/XP/info | `bg-accent text-accent-foreground` |
| `muted` / `muted-foreground` | Subdued text/backgrounds | `text-muted-foreground bg-muted` |
| `destructive` | Error/delete actions | `bg-destructive text-destructive-foreground` |
| `success` | Positive outcomes | `bg-success text-success-foreground` |
| `warning` | Amber — real warnings/alerts | `bg-warning text-warning-foreground` |
| `border` / `border-strong` | Borders | `border-border` / `border-border-strong` |
| `surface` / `surface-alt` | Elevated surfaces | `bg-surface` / `bg-surface-alt` |
| `ring` | Focus rings | `ring-ring` |

### Gamification Tokens

| Token | Color | Tailwind Class |
|-------|-------|---------------|
| `xp` | Teal | `text-xp bg-xp` |
| `streak` | Purple | `text-streak bg-streak` |
| `mastery` | Purple | `text-mastery bg-mastery` |
| `positive` | Lime | `text-positive bg-positive` |
| `level-bronze` through `level-diamond` | Tier metals | `bg-level-bronze` etc. |

### Chart Tokens

`chart-1` through `chart-5` for consistent chart colors.

### Gradients

| Gradient | Class |
|----------|-------|
| Primary→Secondary | `bg-gradient-primary` |
| Success→Accent | `bg-gradient-success` |
| Mastery→Streak (purple) | `bg-gradient-warm` |
| Surface fade | `bg-gradient-surface` |
| Gold | `bg-gradient-gold` |
| Diamond | `bg-gradient-diamond` |

### Shadows

| Shadow | Class | Use |
|--------|-------|-----|
| Soft | `shadow-soft` | Default card shadow |
| Elevated | `shadow-elevated` | Hover/raised elements |
| Glow | `shadow-glow` | Primary glow effect |
| Glow Success | `shadow-glow-success` | Success glow |
| Glow Streak | `shadow-glow-streak` | Streak fire glow |
| Glow Mastery | `shadow-glow-mastery` | Mastery/rank glow |
| Glow Positive | `shadow-glow-positive` | Positive feedback glow |

### Border Radius

Base radius: `12px` (playful/rounded). Use `rounded-sm` through `rounded-2xl` which all derive from `--radius`.

### Font

Inter as primary sans-serif. Use Tailwind's `font-sans`.

### Animations

Available: `pulse-glow`, `bounce-in`, `slide-up`, `scale-in`, `streak-flame`, `xp-fill`, `level-up`, `confetti-fall`, `shimmer`.

### Rules for Styling

1. **Always use design tokens.** Never hardcode `#8B5CF6` — use `bg-primary`.
2. **Dark mode is supported.** Tokens auto-switch. Don't use `dark:` prefix for token colors — they handle it via CSS variables.
3. **Use component classes from globals.css** for gamification elements: `.xp-bar`, `.streak-badge`, `.level-badge-*`, `.achievement-card`, `.btn-gamified`, `.score-display`, `.leaderboard-row`, `.rank-badge-*`.
4. **Use `.focus-ring`** utility for keyboard-accessible focus states.
5. **Animation delays:** `.animation-delay-100` through `.animation-delay-500` for staggered effects.

## Zustand Store Architecture

### Rules

1. **One store per domain.** `authStore`, `onboardingStore`, `gamificationStore`, `leadsStore`, etc.
2. **Stores live in `src/store/`.** Not inside features.
3. **Interface first.** Define the full state + actions interface before implementation.
4. **No cross-store imports in store files.** If store A needs data from store B, the component passes it.
   - Exception: `useGamificationStore` is initialized from `authStore` after sign-in — this is the only acceptable cross-store dependency.
5. **API calls live in stores or feature API modules.** Not in components.
6. **Guard against duplicate initialization.** Check `initialized` and `loading` before fetching:
   ```tsx
   initialize: async () => {
     const { initialized, loading } = get();
     if (initialized || loading) return;
     set({ loading: true });
     // ... fetch data
   }
   ```

### Store Template

```tsx
import { create } from 'zustand';

interface MyDomainState {
  // Data
  items: Item[];
  selectedItem: Item | null;

  // UI state
  loading: boolean;
  error: string | null;
  initialized: boolean;

  // Actions
  initialize: () => Promise<void>;
  fetchItems: () => Promise<void>;
  selectItem: (item: Item) => void;
}

export const useMyDomainStore = create<MyDomainState>((set, get) => ({
  items: [],
  selectedItem: null,
  loading: false,
  error: null,
  initialized: false,

  initialize: async () => {
    const { initialized, loading } = get();
    if (initialized || loading) return;
    set({ loading: true, error: null });
    try {
      // fetch data
      set({ items: data, initialized: true, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false, initialized: true });
    }
  },

  fetchItems: async () => {
    // ...
  },

  selectItem: (item) => set({ selectedItem: item }),
}));
```

## API Communication

### Auth-Aware Fetch

Use `authFetch` from `src/lib/api/authFetch.ts` for all API calls. It handles:
- Token injection from auth store
- Token refresh with deduplication
- Expiry checks with 60-second buffer
- Returns `{ data, error, status }` typed result

### Feature API Pattern

Each feature module has an `api/index.ts` that exports typed fetch functions:

```tsx
// src/features/leads/api/index.ts
const API_URL = process.env.NEXT_PUBLIC_API_URL;

export async function getLeads(token: string, page = 1): Promise<LeadListResponse> {
  const params = new URLSearchParams({ page: String(page) });
  const response = await fetch(`${API_URL}/api/intelligence/leads?${params}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (!response.ok) throw new Error('Failed to fetch leads');
  return response.json();
}
```

### Rules

1. **Token is always passed explicitly** to API functions (from store's `getToken()`).
2. **Throw on error.** API functions throw; callers (stores/components) catch and handle.
3. **Type the response.** Every API function has an explicit return type.
4. **Base URL from env.** Always use `process.env.NEXT_PUBLIC_API_URL`.

## Feature Module Architecture

When building a new feature:

```
src/features/my-feature/
├── components/
│   ├── MyFeatureList.tsx
│   ├── MyFeatureCard.tsx
│   └── index.ts           # export { MyFeatureList } from './MyFeatureList';
├── api/
│   └── index.ts            # API client functions
├── hooks/                   # Optional: feature-specific hooks
│   └── useMyFeature.ts
├── types/                   # Optional: feature-specific types
│   └── index.ts
└── index.ts                 # Public API barrel export
```

- Components in the feature are only imported by pages in `src/app/` or by other features via the barrel export.
- API functions are called from the corresponding Zustand store.
- Keep feature modules self-contained. Shared UI goes in `src/components/`.

## Page Architecture (App Router)

```
src/app/my-route/
├── page.tsx                 # Page component ('use client' if interactive)
├── layout.tsx               # Optional: shared layout for nested routes
├── loading.tsx              # Optional: loading UI (Next.js convention)
├── error.tsx                # Optional: error boundary (Next.js convention)
└── components/              # Optional: page-local components
    └── SomeLocalComponent.tsx
```

### Rules

1. **Pages are thin.** They compose feature components and connect stores. Minimal logic.
2. **Auth guard.** Protected pages check auth state and redirect to `/auth/login` if unauthenticated.
3. **Onboarding guard.** Pages check `profile.onboarding_completed` and redirect to `/onboarding` if incomplete.
