# Workplace (frontend)

UI for **Phase 1** integrations (OAuth, sync) and **Phase 2** intelligence human-in-the-loop review.

## Files

| File | Role |
|------|------|
| `api.ts` | `fetch` wrappers → backend `/api/workplace/*` |
| `types.ts` | TypeScript shapes — keep aligned with `shared-contracts/typescript/workplace/types.ts` |

## Related UI (outside this folder)

| Component | Location |
|-----------|----------|
| Connect / sync cards | `components/integrations/WorkplaceIntegrationsSection.tsx` |
| HITL approve / edit / discard | `components/company-dna/WorkplaceInsightsReviewPanel.tsx` |

## Rules

- No business logic here — backend + `workplace-intelligence` own orchestration.
- After OAuth redirect (`?workplace_connected=1`), integrations section triggers background sync.

## Backend counterpart

[backend/app/features/workplace/README.md](../../../../backend/app/features/workplace/README.md)
