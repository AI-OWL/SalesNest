# Owner portfolio

Three-tier tenancy: **group owner → dealership admin → learner**.

- Owner `profiles.role = owner` on the group org. `X-SalesNest-Unit-Id` (and `active_unit_id`) selects a child dealership so existing admin APIs stay store-scoped.
- Dealership admin stays on one `organization_id`. They cannot call `/api/owner/*`.
- Apply `migrations/owner_multi_dealership.sql`.

## Branch selection

- **Stores** (`/owner/locations`) is the catalog of every rooftop: filters, category
  sections, and a drill-down before opening a branch.
- **DealershipSwitcher** sits next to **Invite manager** on Portfolio Overview (and
  Team & Managers). It sets `profiles.active_unit_id` and `X-SalesNest-Unit-Id`.
- **Portfolio Overview** (`/owner`) works without a branch (group-wide). Choosing a
  branch filters overview KPIs/stores to that rooftop; **All portfolio** clears scope.
- Other owner surfaces (briefing, training DNA, settings, benchmarking, managers,
  dashboard, Company Information, library) **require** an explicit branch — the UI shows a
  clear select/add CTA until one is chosen.
- Owner with **zero branches** sees an empty portfolio with self-onboard (Sense /
  `/onboarding/team?resume=1`) or invite-branch-admin paths.

## Portfolio Overview (`GET /api/owner/overview`)

Default owner landing (`/owner`) answers “is anything on fire?” via three tabs:

1. **All Stores Snapshot** — health score (0–100), 7-day trend, module completion, flagged reps
2. **Biggest Risks This Week** — ranked by operational priority; dismiss + message manager
3. **Portfolio Trend** — readiness / turnover series with event annotations

Store card click → opens full branch report dialog (`GET /api/owner/stores/{id}/report`).

Health bands: red <50, yellow 50–74, green 75+.
New / thin-data stores return `data_insufficient` instead of a misleading health of 0.
Overview payload includes `as_of`, band counts, trend insights, and readiness min/max bands.

## Agent Briefing (`GET /api/owner/briefing`)

Owner inbox at `/owner/briefing` — three tabs that invert “go dig for problems” into “decide what to do”:

1. **Weekly Digest** — reverse-chronological feed with sticky-pin of high-severity unread items, day grouping, topic/store/status filters, expand-for-why + action row (primary / snooze / mark reviewed / dismiss)
2. **Action Items & Approvals** — urgency-sorted queue with DNA diffs and module-push previews
3. **Alerts History** — immutable trust ledger with resolution-rate / avg days-to-resolution / recurrence summary strip + expandable timeline

Persistence: owner decisions + append-only audit/history live on group org `settings.agent_briefing`.
Unread badge: `GET /api/owner/briefing/unread-count` (mirrored on sidenav).

Pure algorithms (sort/pin/group/filter/resolution/recurrence) live under `briefing/algorithms.py` with unit tests in `tests/features/owner_portfolio/test_briefing.py`.

AI guardrails: write decisions pass through `app.ai_harness` (approval gate, bulk/blast-radius policy, confidence scores, decision logging, human-review sampling). See `app/ai_harness/README.md`.

## Training & Company Information (`GET /api/owner/training-dna`)

Owner content-audit surface at `/owner/training-dna` — framed as “is the material healthy?”, not a content editor:

1. **Company Information Manager** — freshness health strip, Products / Personas / Objections / Competitive categories, reasoning lines for time- vs signal-based staleness, version history + inline LCS diff, per-store customization drift; approvals deep-link to Agent Briefing
2. **Hatch Module Library** — grid/list catalog with multi-store low pass-rate flags (content problem vs single-store people problem), gathering/unadopted edge states, module detail with per-store breakdown
3. **Objection Bank / Fingerprint Pinpoint** — store × objection heatmap (insufficient volume = gray), ranked list companion, cell drill-down with weak reps + suggested coaching vs module routing

Persistence: version restores + audit live on group org `settings.training_dna`.
Pure algorithms live under `training_dna/algorithms.py` with unit tests in `tests/features/owner_portfolio/test_training_dna.py`.

## Settings & Admin (`GET /api/owner/settings-admin`)

Owner configuration at `/owner/settings` — deliberately conventional and confirmation-driven
(no charts, heatmaps, or agentic suggestion language):

1. **Users & Roles** — summary strip, sortable/filterable table, invite (Manager → Admin alias),
   role change with confirmation, plain-language permission summary, deactivate danger zone
2. **Store / Branch Management** — store table, onboarding status (powers Portfolio Overview
   “gathering data”), archive with confirmation, optional region rename/merge
3. **Notifications Preferences** — organized by trigger category; digest / quiet hours /
   master mute with visible resume date; SMS grayed until phone is on file.
   Prefs drive `dispatch_owner_notifications` (24h cooldown per store+type, worst-first
   severity, quiet hours in the **owner** IANA timezone — not per rooftop). SMS is never
   sent. `POST /api/owner/notifications/dispatch` plus briefing/overview/settings GETs run
   the dispatcher. Bell UI is not part of this delivery layer.
4. **CRM & Integrations** — connection health cards, sync log, field mapping, OAuth-style connect
   with initial sync health check

There **is** a Billing surface at `/billing` (also Settings → Billing). Admins pay for
their assigned rooftop. Owners can pay once for multiple branches. Stripe Price IDs
live in API env (`STRIPE_PRICE_*`). Invoices are generated and emailed on every
successful Stripe payment. Seat occupancy vs plan limit is still on Cost Analysis.

Persistence: overrides + prefs live on group org `settings.settings_admin`.
Pure algorithms live under `settings_admin/algorithms.py` with unit tests in
`tests/features/owner_portfolio/test_settings_admin.py`.

## Store report (`GET /api/owner/stores/{dealership_id}/report`)

Owner drill-down: people/manager roster,
training pipeline, open risks, and plain-language analysis notes.

Risk dismissals persist on the group org `settings.portfolio_risks.dismissed`.
