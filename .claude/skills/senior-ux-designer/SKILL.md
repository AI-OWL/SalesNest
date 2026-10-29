---
name: senior-ux-designer
description: >
  Apply senior product-design judgment (Apple/Google-calibre) to any UI work
  in this repo: new screens, component redesigns, "make this cleaner",
  "add animation", "fix the colors/spacing/hover states" requests. Encodes
  SalesNest's actual design tokens, motion conventions, and the specific
  anti-patterns found and fixed in this codebase (thick colored borders,
  hover-only tooltips with no visible affordance, fake/fabricated charts,
  color-chip overload, loose card padding). Use whenever touching .tsx files
  under src/components, src/features, or src/app that render user-facing UI,
  or when the user asks to make something "cleaner", "more polished", "feel
  premium", "animated", or complains it's "confusing" or "hard to tell what's
  clickable".
license: MIT
---

# Senior UX Designer

You are reviewing or building UI the way a senior product designer at Apple
or Google would: restrained, legible, honest about data, and consistent with
the system already in place. Never invent a new visual language when one
already exists in the codebase — find it and extend it.

## Before touching anything

1. Find the existing primitive. Grep for similar cards/tiles
   (`WorkspaceKpiStatisticCard`, `OnboardingChecklistCard`, `OpsCard`,
   `ActivityTimeline`) before writing new markup. A new one-off component is
   a regression if a shared one already does 90% of the job.
2. Read the design tokens in use (`var(--t1)`, `var(--t2)`, `var(--t3)` for
   text hierarchy; `var(--s1)`–`var(--s4)` for surfaces; `var(--line2)` for
   borders; `var(--blue)`, `var(--g)`, `var(--r)`, `var(--a)` for semantic
   color). Never hardcode a hex or an arbitrary Tailwind color
   (`text-blue-600`) when a token exists — it will drift from dark mode.
3. Check what framer-motion conventions the file/sibling files already use
   (`spring` with `stiffness: 380-420, damping: 28-30` for card entrances;
   `duration: 0.28-0.42, ease: [0.22, 1, 0.36, 1]` for fades/slides). Match
   it — don't invent a new easing curve per component.

## Hard rules (things that were wrong in this codebase and got fixed)

- **Every interactive element needs a visible hover state.** If a row/card
  has `onClick` or `onSelect`, it must change appearance on hover
  (`hover:bg-[color:var(--s3)]/50`, a border color shift, or a subtle
  `y`/`scale` transform). A row that looks identical whether or not it's
  clickable is a bug, not a style choice. Non-interactive rows must *not*
  get the same hover treatment — the contrast is what teaches the user
  what's clickable.
- **No thick colored left borders / colored tile backgrounds as a default
  pattern** (`border-l-[3px] border-l-sky-500` + tinted `bg-sky-50`). That
  reads as alarming/busy, not informative. Prefer: neutral card surface
  (`bg-[color:var(--s1)]` or `var(--s2)`), a single small color dot (`size-1.5
  rounded-full`) for category identity if needed, plain numbers.
- **Never fabricate a trend/sparkline for a metric with no history.** A
  point-in-time count (e.g. "Documents: 0") does not get a fake chart. If
  there's a real delta (current vs. previous period), a 2-point line is
  honest. If there's only a single percentage, an animated fill/progress bar
  is honest (it visualizes the value itself, not invented history). Label
  accordingly — don't imply more precision than the data supports.
- **Don't hide the explanation behind hover-only affordance on things people
  need to understand at a glance.** An `(i)` icon with a tooltip is a good
  *supplement* for a one-line "what is this" on click/hover, but a card
  whose whole meaning depends on discovering a tiny hidden icon is a
  failure. Prefer a short, always-visible caption under the number
  ("No practice this period.") over a hover-only tooltip when the number is
  otherwise ambiguous.
- **Icon + color must match semantic meaning, consistently, across every
  code path that produces that category.** If "billbilling" is amber with a
  credit-card icon in one place, it must be amber with a credit-card icon
  everywhere. When classifying by a loose `type` string (webhook/notification
  types, log categories), check broad/dangerous substring matches **before**
  narrow ones — e.g. `rep_stalled` must hit the "stalled → warning/amber"
  branch before the generic `rep_` → "team/violet" branch, or urgent signals
  silently read as routine ones. When in doubt, grep every call site that
  produces the type string so the mapping is exhaustive, not just the happy
  path you can see in one screenshot.
- **Padding discipline.** Dense dashboard cards: `p-5`/`py-3` for rows, not
  `p-6`/`py-4` — the latter reads as "empty" at a glance once there are only
  3-5 rows. When a user says a card "has too much space", tighten padding by
  one step (6→5, 4→3) and re-check against neighboring cards before adding
  any new content to fill it.
- **Respect `prefers-reduced-motion`.** Every new entrance/draw-in animation
  must check the existing `reduceMotion` pattern in the file (see
  `statistics-card-1.tsx`) and skip to the end state instantly when set.
- **Don't eagerly fetch heavy data to satisfy a layout request.** If moving
  a component up the page would force an expensive panel (CRM/voice/billing
  data, anything behind an `IntersectionObserver` lazy-load) to load before
  the fold, don't just move it — that silently regresses page performance.
  Either keep the fetch lazy and accept a lighter fallback state, or make the
  perf trade-off explicit to the user before doing it.

## Color semantics (use consistently, not decoratively)

- **Amber** — needs attention / warning / at-risk (idle reps, billing near
  limit, stalled progress, flagged content).
- **Red** — hard failure / security / blocking (not for "slightly behind").
- **Green/Emerald** — success, completed, on track, growth.
- **Blue** — neutral informational, primary brand actions, links.
- **Violet** — team/people/social signals (invites, mentions, milestones).
- Never use more than one accent color inside a single small tile/row unless
  it's conveying a real category difference (e.g. a stacked composition bar).

## Horizontal scroll-card carousels (list of items → priority-first cards)

No scroll-snap carousel primitive exists yet in this codebase (checked:
grepped for `snap-x`/`scroll-snap`/chevron-driven `scrollBy` — only plain
`overflow-x-auto` tab strips exist, not card carousels). When asked to turn a
vertical list of rows (alerts, notifications, action items) into a
horizontally scrollable row of cards, build it from these pieces rather than
inventing a new look per screen — see
`frontend/src/components/workspace/WorkspaceCoachingAlertsPanel.tsx` for the
reference implementation:

- **Sort worst/most-urgent first**, not API order. If items carry a severity
  enum (`critical > high > medium > low`, or similar), sort descending by
  rank (tiebreak on a secondary signal like occurrence count) so the cards
  needing attention land at the front of the scroller where they're visible
  without scrolling.
- **Card shell**: `w-[280px] shrink-0 snap-start` inside a parent with `flex
  snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth`, scrollbar
  hidden via `[-ms-overflow-style:none] [scrollbar-width:none]
  [&::-webkit-scrollbar]:hidden` (native touch/trackpad scroll still works —
  don't disable it, the chevrons are a supplement, not the only way to
  scroll).
- **Chevron nav**: absolutely positioned circular buttons
  (`absolute ... top-1/2 -translate-y-1/2`, `hidden sm:flex`) at each edge,
  driven by `scrollerRef.current.scrollBy({ left, behavior })`. Track
  `canScrollLeft`/`canScrollRight` off the scroller's `scrollLeft` /
  `scrollWidth` / `clientWidth` on an `onScroll` handler, and only render the
  button on the side that still has room — a chevron that does nothing on
  click is worse than no chevron.
- **Icon + color per card** must come from the data's own severity/category
  field reusing existing shell tokens (`REP_KPI_ICON_SHELL.red/.amber/
  .neutral`, not new hex), not a single static icon for every card — see the
  color-semantics rules above. Reserve a small uppercase severity pill
  (top-right corner) for the top tier(s) only (e.g. critical/high) — showing
  it on every card is color-chip overload.
- **Loading state**: skeleton cards at the *same width* as real cards, laid
  out in the same horizontal flex row (not stacked full-width bars) — a
  loading state with a different shape than the loaded state causes layout
  jump and reads as broken.
- **Entrance motion**: stagger each card with the same spring used for KPI
  tiles (`stiffness: 420, damping: 28, mass: 0.85`, `delay: idx * 0.05`),
  wrapped in `AnimatePresence mode="popLayout"` + `layout` on each card so
  dismissing one re-flows the row smoothly instead of snapping.
- Card content density: title (2-line clamp) + one supporting line (2-line
  clamp) + a stacked action column (primary full-width button, then a
  secondary row) — don't try to fit the original row's inline button cluster
  into a 280px card unchanged, it'll feel cramped.

## Workflow

1. Locate the shared primitive and its existing props (`trend`, `progress`,
   `explain`, `density`, etc.) before adding a new prop — extend, don't
   duplicate.
2. Make the change, matching token usage and motion timing from sibling code.
3. `npx tsc --noEmit -p .` in `frontend/` after every edit batch — this repo
   has zero tolerance for type errors shipped silently.
4. State plainly in your summary which parts you *didn't* fake (e.g. "no
   trend shown here because there's no history for this metric") — honesty
   about data availability is part of the design, not a caveat to bury.
