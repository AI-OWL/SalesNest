# Agentic Team Guide

This repo includes an AI "team" for Cursor: 11 specialist roles, each with the judgment of a 10-year professional, plus ready-made commands. Anyone working in this repo can use them. No setup beyond opening the project in Cursor.

---

## 1. Quick start (2 minutes)

1. Open this repo in **Cursor**.
2. Open **Settings → Rules**. You should see `00-core`, `10-stack`, design/motion/UI/backend rules, and `role-*`. If not, see [Troubleshooting](#7-troubleshooting).
3. Start a **new Agent chat** (Cmd/Ctrl+L). Rules load when a chat starts.
4. Type `/` and pick a command, or just describe your task in plain words.

The first line of the reply shows which role was used, for example `Roles: backend-engineer`.

---

## 2. How it works

| Layer | Location | Loaded |
|---|---|---|
| Core router and guardrails | `.cursor/rules/00-core.mdc` | Always (about 30 lines) |
| Role triggers | `.cursor/rules/role-*.mdc` | When relevant, or when you `@mention` them |
| Role knowledge | `.agents/roles/<role>/playbook.md` | Only when that role is chosen |
| Role debugging guide | `.agents/roles/<role>/debug.md` | Only when diagnosing a failure |
| Shared debugging method | `.agents/shared/debugging-method.md` | Only when debugging |
| Commands | `.cursor/commands/*.md` | When you type `/` |

Only the small core file is always in context. Detailed role knowledge is read on demand, which keeps the AI focused and fast.

---

## 3. Commands

Type `/` in the Agent chat, choose a command, then add your details after it.

| Command | Use it when | Example |
|---|---|---|
| `/feature` | Building something new, end to end | `/feature add CSV export to the reports page` |
| `/debug` | Anything is broken, slow, or wrong | `/debug users get a 500 when uploading a photo` |
| `/requirements` | A vague ask needs to become clear requirements | `/requirements client wants "better notifications"` |
| `/tech-design` | A big structural or technology decision | `/tech-design real-time chat for 10k users` |
| `/design-review` | Checking a UI for UX, accessibility, and quality | select the component, then `/design-review` |
| `/test-this` | You need tests for selected code or the current change | select the code, then `/test-this` |
| `/security-review` | Code touches auth, payments, files, or personal data | `/security-review` |
| `/review` | Before merging, review the current diff | `/review` |
| `/ship-check` | Before a release: QA, security, database, deploy go/no-go | `/ship-check` |
| `/incident` | Production problem. Mitigate first, then diagnose | `/incident checkout is returning 504s since 2pm` |

### What each command does

- **`/feature`** runs staged roles: product-engineer, ux-designer, then (only if needed) system-architect, database-engineer, and security-engineer. It then writes an implementation plan and **waits for your OK**, followed by backend and frontend work, QA tests, and a security check. Always read the plan before approving.
- **`/debug`** follows an evidence-first method: define the failure, reproduce it, locate the layer, list ranked hypotheses, change one thing at a time, fix, add a regression test, and report Cause / Fix / Prevention.
- **`/requirements`** produces objective, scope, stakeholders, as-is vs to-be, business rules, acceptance criteria, and open questions.
- **`/tech-design`** produces numbers-based requirements, 2-3 options with tradeoffs, a recommendation (ADR), a Mermaid diagram, failure modes, and a rollout plan.
- **`/design-review`** reports findings as Blocker / Major / Minor with concrete fixes.
- **`/test-this`** lists risks and edge cases, writes tests at the cheapest effective level, runs them, and reports gaps.
- **`/security-review`** reports findings by severity with an exploit scenario and a fix.
- **`/review`** outputs Blocker / Should fix / Nit / Praise with `file:line` and a merge verdict.
- **`/ship-check`** runs QA, security, database, and DevOps checks in order and gives a go/no-go with a rollback plan.
- **`/incident`** proposes the fastest safe mitigation first (rollback, flag off, scale), then diagnosis, then a postmortem outline.

---

## 4. Roles

You can also call any role directly by typing `@role-<name>` in chat.

| Role | Use for | Example |
|---|---|---|
| `product-engineer` | Should we build it? Scope, MVP, metrics, rollout | `@role-product-engineer is bulk export worth building?` |
| `business-analyst` | Requirements, process mapping, business rules, acceptance criteria | `@role-business-analyst clarify the refund rules` |
| `ux-designer` | Flows, states, accessibility, microcopy, usability | `@role-ux-designer design the onboarding flow` |
| `frontend-engineer` | Components, state, forms, performance, browser bugs | `@role-frontend-engineer build the settings page` |
| `backend-engineer` | APIs, business logic, auth flows, jobs, integrations | `@role-backend-engineer design the refund endpoint` |
| `database-engineer` | Schema, indexes, slow queries, migrations | `@role-database-engineer why is this query slow?` |
| `system-architect` | Architecture, boundaries, scaling, ADRs | `@role-system-architect monolith or services?` |
| `devops-engineer` | CI/CD, Docker, Kubernetes, cloud, observability | `@role-devops-engineer fix the failing pipeline` |
| `network-engineer` | DNS, TLS, load balancers, CDN, connectivity | `@role-network-engineer why is the cert failing?` |
| `security-engineer` | Threat modeling, authn/authz, vulnerabilities, secrets | `@role-security-engineer review our login flow` |
| `qa-tester` | Test strategy, automation, flaky tests, bug reproduction | `@role-qa-tester find edge cases for checkout` |

Each role's knowledge lives in `.agents/roles/<role>/`:
- `playbook.md`: how the role thinks, skills, patterns, workflow, checklist, output format
- `debug.md`: how the role diagnoses problems end to end

---

## 5. Best practices

1. **One role per task.** Two when crossing a boundary (for example backend + database). Three only for `/feature`.
2. **One task per chat.** Start a new chat for each task to avoid stale context.
3. **Plain requests work.** You do not have to use commands. The agent picks roles from your description.
4. **Use `/debug` for any bug.** It forces reproduction and root-cause analysis instead of guess-and-patch.
5. **Review plans before approving.** `/feature` pauses for your OK on purpose.
6. **Always check the "Roles:" line.** If it picked the wrong role, say so or `@mention` the right one.
7. **Never skip verification.** The agent should run typecheck, lint, and tests before saying "done." If it does not, ask it to.
8. **Sensitive areas** (auth, money, deleting data, migrations, production config) should always get `/security-review` or a database-engineer check.

### Which role should I pick?

| Situation | Role |
|---|---|
| Unsure it is worth building | product-engineer |
| Vague ask from a client or manager | business-analyst |
| Designing screens or flows | ux-designer |
| Building UI | frontend-engineer |
| Building API or logic | backend-engineer |
| Schema, slow query, migration | database-engineer |
| Big structural decision | system-architect |
| CI, deploy, infra, outage | devops-engineer |
| DNS, TLS, connectivity | network-engineer |
| Auth, secrets, vulnerabilities | security-engineer |
| Tests, flaky tests, release confidence | qa-tester |

---

## 6. Maintaining and extending

- **Agent keeps making the same mistake?** Add one clear line to that role's `playbook.md`.
- **Project facts already live in** `.cursor/rules/10-stack.mdc` (always on) plus `20`–`60` for design, motion, UI, backend, and frontend architecture. Edit those when conventions change; keep each file focused.
- **Add a new role.** Create `.agents/roles/<name>/playbook.md` and `debug.md`, then add a small `.cursor/rules/role-<name>.mdc` (copy an existing one and change the name and description).
- **Add a new command.** Create a markdown file in `.cursor/commands/`. The filename becomes the command name.
- **Keep files short and focused.** Long files get skimmed and cost context.
- **Commit changes** so the whole team shares the same setup.

Example of a role trigger file:

```markdown
---
description: One-line summary of when to use this role
alwaysApply: false
---
Act as the 10-year <role>. Read `.agents/roles/<role>/playbook.md` and follow it.
If diagnosing a failure or bug, also read `.agents/roles/<role>/debug.md`.
```

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| No `/` commands appear | Open the project root folder in Cursor (the one containing `.cursor`), then start a new chat |
| Rules not listed in Settings → Rules | Check that `.cursor/rules/` exists at the project root and files end in `.mdc`; restart Cursor |
| Agent ignores a role | Name it directly with `@role-<name>`, or say "use the <role> role" |
| Agent loads too many roles | Remind it: one role per task, read only that playbook |
| Replies feel generic | Confirm `10-stack.mdc`–`60-*.mdc` exist under `.cursor/rules/` and start a new chat |
| Hidden folders not visible | Mac Finder: Cmd+Shift+. | Windows Explorer: View → Show → Hidden items |

Cursor updates its rules and commands behavior often. If something behaves differently, check the current Cursor docs for the exact format in your version.

---

## 8. Folder map

```
.cursor/
  README.md                  quick index of rules + commands
  rules/
    00-core.mdc              always-on router and guardrails
    10-stack.mdc             always-on SalesNest stack / commands
    20-design-system.mdc     colors, tokens, theme (frontend)
    30-motion.mdc            animation conventions (frontend)
    40-ui-patterns.mdc       UI interaction + anti-patterns
    50-backend.mdc           FastAPI feature conventions
    60-frontend-architecture.mdc  folders, state, data fetching
    role-<name>.mdc          11 small role triggers
  commands/
    feature.md  debug.md  requirements.md  tech-design.md  design-review.md
    test-this.md  security-review.md  review.md  ship-check.md  incident.md
.agents/
  shared/debugging-method.md
  roles/<role>/playbook.md
  roles/<role>/debug.md
Agentic_setup.md             this document
cursor-agentic-team/         upstream generic template (not the live root set)
```