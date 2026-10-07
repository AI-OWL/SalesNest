# Engineering guide

How to write SalesNest code so it stays organized, readable, and safe to change. This is the working standard for backend, frontend, and AI work in this repository.

Read [PRODUCT.md](PRODUCT.md) for what the product is, and [PRODUCT_LANGUAGE.md](PRODUCT_LANGUAGE.md) for the words the interface is allowed to use. This document is about structure and judgment, not product copy.

---

## How to take a task

Do this before opening a file. The order is the point.

1. **Name the user and the job.** Rep, Manager, Admin, Owner, or platform operator. What question are they answering, and what can they click when they are done? If the task is internal (a worker, a migration, a prompt), name the caller and the failure they will see.
2. **Find the existing home.** Search for the feature folder, the route, and the screen that already owns this behavior. Extend that home. Do not start a second copy of the same idea under a new name.
3. **Trace the data.** Where does the value come from (database, CRM, session, LLM)? What is already computed? What is missing? Do not invent a number, a name, or a dollar figure the system does not have.
4. **Choose the layer.** A label change stays in presentation. A formula that several screens share becomes a pure function. A new fact about the business becomes an API field with a schema. A new table is a last resort.
5. **Write the smallest change that finishes the job.** Match the surrounding file’s style. Add a test for any rule that can be wrong without looking at the UI (sorting, thresholds, permissions, parsing).
6. **Check the neighbors.** Other roles, empty data, thin data, and the screens that read the same state. A fix that is correct on one dashboard and wrong on the next is not finished.

If you cannot point to the folder that should own the change, stop and look again. New top-level areas are rare.

---

## Repository map

```text
SalesNest/
  apps/                  Deployable backends and workers
    api/                 FastAPI application. Start here for product behavior.
    ai-orchestrator/     LangGraph workflows
    voice-agent/         Live voice worker
    ingestion-worker/    Background sync
    mcp-data-services/   Tool servers used by agents
    training-hub/        Scenario content loaded by the API
    course-video-remotion/
  frontend/              Next.js app
  infrastructure/        Terraform. awsdev is legacy. gcpdev is the current cloud.
  docs/                  Product and engineering docs
  scripts/               One-off operational scripts
```

Local setup lives in [LOCAL_SETUP.md](LOCAL_SETUP.md). Secrets never go in docs or in git. See [SECRETS.md](SECRETS.md).

### API application

```text
apps/api/app/
  core/          Config, database, security. Shared by every feature.
  models/        SQLAlchemy tables. One place for a table, not one per feature.
  features/      Product behavior, one folder per domain.
  services/      Shared services that are not a single feature (email, LMS helpers).
  prompts/       Jinja templates. Prompts are code. Review them like code.
  voice/         Real-time voice behavior.
  workspace/     Connectors and ingestion contracts.
  ai/            Session orchestration helpers used by features.
  ai_harness/    Approval, grounding, and decision logging for agent writes.
  llm_guardrails/ Checks that run before model output is trusted.
  middleware/
  lib/           Small shared helpers.
  utils/
```

A feature folder is the unit of work:

```text
apps/api/app/features/<domain>/
  routes.py      HTTP only. Auth, status codes, call the service.
  schemas.py     Request and response shapes. Sometimes named dto.py.
  service.py     The use case. Orchestrates repositories and other features.
  algorithms.py  Pure functions when the rules are non-trivial (sort, rank, score).
  repository.py  Queries, when the SQL is large enough to leave the service.
```

Not every feature has every file. Add a file when the current one is doing two jobs. `owner_portfolio/` is the reference for a larger domain: routes stay thin, and ranking, briefing, and training-DNA rules live in their own modules with tests under `apps/api/tests/features/`.

Mount new routers from the API entrypoint the same way neighboring features are mounted. Do not hide a router inside a random import.

### Frontend application

```text
frontend/src/
  app/           Routes only. A page composes features. It does not own business rules.
  features/      Product areas (hatch-admin, owner-portfolio, team, training, …).
  components/    UI shared by more than one feature (layout, analytics chrome, ui/).
  lib/           Pure helpers, API clients, wording, auth. No React if it can be avoided.
  hooks/         React hooks shared across features.
  store/         Client session state (auth and a few stores). Not a second database.
  providers/
  types/
  styles/
```

Inside a feature:

```text
frontend/src/features/<domain>/
  components/    Screens and pieces used only here
  api.ts         Calls to the backend for this domain
  model.ts       View models and sorts that do not need React
  index.ts       Public exports, when other features import this area
```

A route file under `app/` should stay short: read auth, load data, render a feature component. If a `page.tsx` grows past a composition layer, move the body into `features/`.

Shared wording and KPI math live in `frontend/src/lib/wording/`. Role labels and comparison rules go there, not as new string literals inside each card.

---

## Backend patterns

**Routes validate and delegate.** A route checks the caller, parses the body with a schema, and returns the service result. It does not compute rankings, call an LLM, or assemble a multi-step workflow inline.

**Schemas are the contract.** Name fields in snake_case to match the API. Do not return extra keys “in case the UI wants them.” If the UI needs a derived line (“down from 22%, target 40%”), either compute it in one shared function or return the raw inputs and let the client format them. Do not format the same fact in three endpoints with three wordings.

**Services own the use case.** They may call repositories, other feature services, and the model. They do not import FastAPI request objects.

**Pure rules get their own function.** Sorting, health bands, stall detection, percentiles, and “not enough data” thresholds are easy to get wrong and easy to test. Put them in `algorithms.py` or a named module with no database and no network. `owner_portfolio/training_dna/algorithms.py` and `owner_portfolio/briefing/` are the pattern.

**Queries stay bounded.** Filter by organization (and by unit, when the caller is an Owner checked into a location) in the query. Do not load a tenant’s full history into Python to filter it. List endpoints take a limit. Default limits stay modest. Add an index when a new filter will run on every page load.

**Tenancy is part of the function signature.** An Admin sees one organization. An Owner sees the group, and a selected unit when the request carries `X-SalesNest-Unit-Id`. Never trust an id from the body without checking it belongs to the caller’s org.

**Migrations are forward-only and small.** A schema change ships with the code that reads it. Do not rename a column and update half the readers.

---

## Frontend patterns

**One source for a role.** Use `useAuthRole()` from `frontend/src/lib/auth/useAuthRole.ts`. Do not re-derive role from a profile field inside a component.

**One source for words that change by role.** Add a key under `frontend/src/lib/wording/`. Components read it. Do not copy a sentence into a second screen.

**Server state stays in the query cache.** Fetch with the existing `authFetch` / feature API helpers and React Query. Do not mirror the same list into a Zustand store. Zustand is for session and UI state that is not the server’s copy.

**Derive, don’t duplicate.** If a percentage, rank, or “who is behind” line is shown in more than one place, compute it in `lib/` and pass the result in. The component renders. It does not reimplement the formula.

**Empty and thin data are states, not zeros.** A new location with too little activity is “still gathering data, not yet scored.” It is not health `0` and it is not an at-risk flag. A recommendation that cannot name a person, a module, or a location is omitted. Do not fill the gap with generic advice.

**Files stay narrow.** A component that fetches, formats, sorts, and renders three layouts gets split: fetch in the page or a hook, rules in `lib/` or `model.ts`, presentation in the component.

**Styling uses the tokens already on the screen.** Prefer existing classes and `var(--t1)`, `var(--line)`, and the hatch or owner shells. Do not introduce a one-off color scale for a single card.

**Product words stay locked.** Rep, Manager, Admin, Owner, Prospect, Training, Hatch, Practice, Scenario, Company Information, Analytics. See PRODUCT_LANGUAGE.md. Do not rename them in passing.

---

## Data structures and algorithms

Pick the structure for the question you are answering, then keep the hot path small.

| Question | Structure | Why |
| --- | --- | --- |
| Lookup by id while building a response | `dict` / `Map` | One pass to index, one pass to read. Do not scan a list inside a loop. |
| Unique callers, modules, or stores | `set` / `Set` | Membership and de-dupe. |
| Stable order the user can see (rank, risk, recency) | list, sorted once | Sort at the boundary. Do not sort again in every child component. |
| Top K of a large list | heap, or sort and slice if N is already in memory and small | Owner and manager lists are usually small after the query limit. Say so in a comment if you choose a full sort on purpose. |
| Running totals, averages, percentiles | one pass, or a counted accumulator | Do not recompute the average from scratch for every row. |
| “Which module are people stuck on?” | `dict` of counts, then one max | This is a frequency map, not a nested scan per rep. |
| Prefix search or autocomplete | start with a bounded query | Do not load the glossary into the client to scan it. |
| Text similarity, diffs, RAG chunks | the existing pipeline | Do not add a second chunker or a second embedding store beside `onboarding_rag/` or workspace ingestion. |

Complexity budget for a request handler:

- Indexing and grouping: O(n) after the query returns.
- One sort of that result: O(n log n), n already limited.
- Anything quadratic (compare every rep to every rep, every store to every module cell in Python when the SQL could aggregate) needs a reason written next to it.

Rules of thumb:

- **Push filters into the query.** Organization id, date window, and status belong in SQL.
- **Aggregate in the database when the raw rows are not needed.** A team average does not require shipping every lesson event if the endpoint only returns the average and a short named list.
- **Name the threshold.** `READINESS_TARGET_PCT`, minimum sessions before a location is scored, minimum deals before a dollar claim. Constants live next to the function that uses them, or in the shared wording/math module when the UI and the API must agree.
- **Make ranking explicit.** Risk rank 1 means the weakest scored location, and thin-data locations are excluded. Write that in the function docstring so the next sort does not “fix” it into alphabetical order.
- **Deterministic ties.** When two scores match, break the tie with a stable key (name or id) so the UI does not shuffle between renders.

Algorithms that encode product policy ship with a unit test: a few rows in, the expected order or label out. Frontend tests of this kind live next to the module (`kpiMath.test.ts` is run with `npx tsx`). API tests live under `apps/api/tests/features/<domain>/`.

---

## AI and model work

Treat model output as untrusted input.

- Prompts live in `apps/api/app/prompts/` as Jinja templates, registered the same way as the neighboring template. Do not bury a long prompt inside a Python string in a route.
- A generation path that writes content a customer will see goes through the existing guardrails (`llm_guardrails/`, `ai_harness/`). Do not add a side door that skips fact checks because the call is “just a summary.”
- Ground claims in data you actually loaded. If the model is asked for a coaching line, pass the rep’s name, the module, and the score. If those are absent, return nothing rather than a plausible sentence.
- Temperature, token limits, and retries stay next to the existing client call. Do not add a new provider client for one feature.
- Voice and practice behavior stays in `voice/` and the voice-agent app. The API owns session records and scoring. Do not duplicate the persona rules in the frontend.
- Log enough to debug a bad answer (prompt id, model, input ids) and do not log secrets, raw credentials, or full transcripts into an unstructured info log if the surrounding code already redacts them.

Caching: cache a model result only when the inputs are explicit (user, module, content hash) and a later edit of Company Information invalidates it. An unbounded in-memory cache on the API process is not a cache strategy.

---

## Performance

Measure before restructuring. Then apply the cheapest fix that matches the evidence.

1. **Too many rows.** Add a limit, a date window, or a SQL aggregate.
2. **Too many round trips.** Batch ids (`WHERE id = ANY(...)`) instead of one query per rep.
3. **Work repeated per request.** Memoize a pure function inside the request, not on a global that survives forever.
4. **Work on the client.** Do not ship a heatmap of every cell if the screen shows eight names. Do not recompute a sort inside render without `useMemo` when the input is a large list.
5. **Hot endpoints.** Health checks and unread counts stay cheap. They must not call an LLM.

N+1 queries and unbounded `SELECT *` on growing tables are defects, not style nits.

---

## Errors, logs, and failure

- Return a clear client error for bad input and for permission failures. Do not describe internal table names or stack traces in the response body.
- Background jobs (`feedback/background.py` and workers) record failure and can be retried. They do not take down the request that enqueued them.
- A timeout on an upstream (CRM, model, voice) degrades the feature. The rest of the page still loads. Show the last honest state, not a fabricated score.

---

## Formatting and review

Match the file you are editing.

- Python: type hints on new functions, especially service boundaries. Formatting follows whatever the file already uses; do not reflow an entire module to apply a new preference.
- TypeScript: explicit types on exported functions and on data that crosses the network. Prefer a named type over a long inline object when it is reused.
- Imports: local aliases already used in the frontend (`@/features/...`, `@/lib/...`). Do not add a deep relative path that crosses a feature boundary if an alias exists.
- Names: verbs for functions (`buildReadinessPanel`, `getStallBottleneck`), nouns for modules and types. Avoid abbreviations that are not already in the codebase.
- Comments explain a constraint or a tradeoff. They do not restate the code.
- Dead code goes away in the same change. Do not leave a second implementation “for now.”

A review looks for:

- The change lives in the right folder.
- Permission and tenancy are enforced on the server, not only hidden in the UI.
- New numbers have a comparison, a named person, or a next action, per the product rules for KPIs.
- Thin data cannot look like failure.
- A pure rule has a test.
- No new secret, no new product synonym, no second copy of an existing helper.

---

## Checklist before you call it done

- [ ] The behavior sits in an existing feature folder, or a new folder was justified because no owner existed.
- [ ] Routes stay thin. Rules that can be unit tested are not buried in JSX or in a route function.
- [ ] Lists are limited, scoped to the caller’s organization, and indexed or aggregated appropriately.
- [ ] Role-specific copy comes from `lib/wording` (or the API equivalent), not a fresh hardcoded sentence.
- [ ] Empty and thin-data states are explicit.
- [ ] Model output is grounded and guarded, or the task does not call a model.
- [ ] Tests cover the sorting, threshold, or permission rule you added.
- [ ] You opened the other screen that reads the same data and it still makes sense.
