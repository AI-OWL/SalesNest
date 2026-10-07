# Company Information hardening: follow-up tickets

Logged during the Onboarding & Company Information Hardening build. None of these are fixed by that change.

---

## 1. Delete the old 10 MB PDF/Word extractor and fix the docs

**Why.** Two extraction paths can disagree about what Company Information says. The older one only reads PDF/DOCX up to 10 MB and is no longer reachable from any mounted screen, so the docs describe a limit users never hit and the code is dead weight that will drift.

**What is dead (verified 2026-10-06 by tracing imports to `src/app` routes).**

Backend endpoints:
- `POST /api/onboarding/extract-document` in `apps/api/app/features/onboarding/routes.py` (around line 254).
- `POST /api/hatch/admin/extract-document` in `apps/api/app/features/hatch_admin/routes.py` (around line 361).

Frontend callers, none reachable from a route:
- `frontend/src/features/onboarding/onboardingSourcesApi.ts` → `extractOnboardingDocument`, used by `analyzeOnboardingSources.ts`.
- `frontend/src/features/hatch-admin/api/companyAnalyzer.ts` → `extractDocument` (re-exported from `hatch-admin/api/index.ts`).
- These are used only by `TeamOnboardingFlow.tsx`, `OnboardingEntryFlow.tsx`, `CompanyDnaOnboardingWizard.tsx` and `company-dna-create/CompanyDnaCreateScreen.tsx`. Nothing under `src/app` imports any of them. The live routes `/onboarding/team` and `/onboarding/owner/dna` use `SimplifiedTeamOnboardingFlow`. `settings/integrations/callback/hubspot/page.tsx` and `teamBlockReview.tsx` mention them in comments only.

**Not in scope, but related.** `POST /api/company-dna/library-hatch-wizard/extract-document` (6 MB, used by `ModuleCreateFlows.tsx` and `ModuleCreateChatExperience.tsx`) is live. It is a third extractor for module creation. Decide separately whether it should call `onboarding_rag.extraction`.

**Steps.**
1. Delete the two endpoints, their response schemas, and any `ALLOWED_EXTENSIONS` used only by them.
2. Delete the unreachable frontend flows and API helpers listed above. Move any type still imported elsewhere first; run `npx tsc --noEmit` to find them.
3. In `docs/Client_Onboarding.md`, remove the "separate, older extract … PDF or Word only, up to 10 MB" bullet and the "Older PDF/Word extract on some screens" row in the size table.
4. Grep for `extract-document` again and confirm only the library wizard remains.

**Acceptance.** No route can reach a 10 MB PDF/DOCX-only extractor. The docs list one onboarding ingest path. The API and frontend test suites pass.

---

## 2. Suggest-band values are saved to Company Information at submit without anyone confirming them

**Why.** Extraction marks each field `auto_apply` (confidence at or above the field threshold, 0.78 by default or 0.85 for company name), `suggest` (below threshold but at least 0.45, `_SUGGEST_FLOOR` in `pipeline.py`), `skip` or `conflict`. The design intent is that `suggest` values are shown for a human to accept. At submit, though, `fieldText()` in `frontend/src/features/onboarding/simplifiedTeamOnboardingSubmit.ts` (line 96) returns the value for any field except `conflict`. So low-confidence suggestions are written into `company_dna` and the onboarding blocks as if confirmed.

**Already done.** Conflicted fields are excluded (`autofill === 'conflict'` returns `''`, with a test in `simplifiedTeamOnboardingSubmit.test.ts`). The 0.78/0.85 thresholds were deliberately left unchanged.

**Proposed fix (needs a product decision).** Pick one:
- **Option A:** save only `auto_apply` values at submit and leave `suggest` values as pre-filled text the admin must keep or edit on the review step.
- **Option B:** save `suggest` values but mark them unconfirmed in `company_information_field_meta` (for example `value_source = 'extraction_suggested'`) so the health view shows "Confirm this is current".

**Acceptance.** A test in `simplifiedTeamOnboardingSubmit.test.ts` shows a `suggest` field is not saved as confirmed under the chosen option. The review step still pre-fills it. The 80% completeness gate is unchanged.

---

## 3. (Optional) The 400-word section-note limit is documented but not enforced

**Why.** `docs/Client_Onboarding.md` lists "Typed answer on a field: 400 words", but neither the upload-step textarea nor `/api/onboarding/rag/ingest` (`section_notes`) enforces it. Quick answers are enforced at 80 words on both sides.

**Fix.** Either enforce 400 words with a counter in `TeamDocumentUploadStep.tsx` plus a server check in `routes.py` (mirroring `quick_answers.py`), or remove the limit from the docs.
