## Description

Improves Hatch admin onboarding to be more Stripe/PostHog/Jira-style: dashboard-first, lightweight, with the ability to resume setup from any step.

- **Setup progress strip** in the Hatch admin layout: shows “X of 7 complete” and a progress bar when setup is incomplete; step links (Company DNA → … → Invite New Hires) and a “Resume” link to the next incomplete step. Strip only appears when setup is not complete.
- **Company DNA refactored into a 4-step wizard**: Basics (name, industry, size, website) → About (description, one-pager) → Target (prospect roles, ICP, target size) → Sales & AI (methodology, generate insights). Stepper is clickable; “Save & Next” / “Back” per step; “Back to Dashboard” always available so users can leave and resume.
- **Company document upload and digest**: In the DNA “About” step, admins can upload a PDF or DOCX (e.g. one-pager, pitch deck). Backend extracts text via new `POST /api/hatch/admin/company-dna/upload-document`; frontend offers “Use for description” (first 2000 chars) and “Use for one-pager” (full text) to pre-fill Company DNA fields.

## Type of change

- [x] Feature
- [ ] Bug fix
- [ ] Refactor
- [ ] Docs / config

## Areas

- [ ] Frontend
- [ ] Backend
- [x] Both

## Checklist

- [x] Code follows project conventions (see `CLAUDE.md` / `frontend/CLAUDE.md` / `backend/CLAUDE.md`)
- [x] No unrelated changes or refactors
- [x] Tested locally (frontend and/or backend as relevant)

## Notes

- **Backend:** New dependencies in `requirements.txt`: `pypdf`, `python-docx`. Run `pip install -r requirements.txt` (or `pip install pypdf python-docx`) before testing.
- **Frontend:** `authFetch` was updated to skip setting `Content-Type` when the request body is `FormData`, so file upload works correctly.
- Existing behavior preserved: checklist progress, navigation, “Save & Continue” from last DNA step to sales-outcomes, and all existing API contracts unchanged.
