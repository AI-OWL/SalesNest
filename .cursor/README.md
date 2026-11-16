# Cursor setup (SalesNest)

Project rules and slash commands for Agent chat. Start a **new chat** after changing rules so they reload.

## Layout

```
.cursor/
  rules/           # .mdc rules (always-on + glob + role triggers)
  commands/        # type / in Agent chat
.agents/
  roles/<role>/    # playbook.md + debug.md (loaded on demand)
  shared/          # debugging-method.md
```

## Rules index

| File | When |
|---|---|
| `00-core.mdc` | Always — role router + guardrails |
| `10-stack.mdc` | Always — monorepo, libs, commands |
| `20-design-system.mdc` | Frontend — colors, tokens, theme |
| `30-motion.mdc` | Frontend — card pop-in, KPI count-up, reduced motion |
| `40-ui-patterns.mdc` | Frontend UI — interaction + anti-patterns |
| `50-backend.mdc` | `apps/api` — FastAPI feature conventions |
| `60-frontend-architecture.mdc` | Frontend — folders, state, fetching |
| `role-*.mdc` | When relevant or `@mention` — specialist roles |

## Commands

`/feature` `/debug` `/requirements` `/tech-design` `/design-review` `/test-this` `/security-review` `/review` `/ship-check` `/incident`

See `Agentic_setup.md` at repo root for how to use roles and commands day to day.

Upstream template copy also lives in `cursor-agentic-team/` (generic). **This** `.cursor/` is the live SalesNest-tuned set — edit here.
