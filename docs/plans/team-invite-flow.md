# Team Invite Flow — Architecture & Implementation

## 1. Overview

This document describes the end-to-end team invitation flow for SalesNest/Hatch: who can invite, how email is sent, token validation, accept flow, and post-accept onboarding. It complements [plan-2-team-invitations.md](./plan-2-team-invitations.md) with a single reference for implementation and testing.

## 2. Roles & RBAC

- **Who can send invitations (email or create link):** `owner`, `admin`, or `manager` (enforced in `GET /api/invitations/list` and `POST /api/invitations/send`, `POST /api/invitations/create-link`).
- **Invitable roles:** Only `rep` and `manager` (enforced via Pydantic schemas `SendInvitationsRequest`, `CreateInviteLinkRequest`).
- **Accept:** Any user with a valid token and no existing organization can accept. Their `profile.role` is set from the invitation/link (`rep` or `manager`). RBAC for subsequent actions is based on this assigned role.

## 3. Email Service

- **Provider:** Resend (configurable via `RESEND_API_KEY`). If the key is not set, the backend logs the invite details and does not send a real email (dev-friendly).
- **Config (backend):**
  - `RESEND_API_KEY` — optional; when set, invite emails are sent via Resend.
  - `EMAIL_FROM` — optional; e.g. `SalesNest Team <noreply@yourdomain.com>`. Resend may require a verified domain.
  - `FRONTEND_URL` — used to build invite links: `{FRONTEND_URL}/invite/{token}`.
- **Template:** One HTML template for team invite email. Variables: inviter name, organization name, role, accept URL, expiry (e.g. 7 days). Optional Hatch-specific copy when `hatch_required` is true (can be added later).
- **When email is sent:** On `create_email_invitation` (called from `POST /api/invitations/send`). After creating the `TeamInvitation` row and flushing, the service calls the email sender with the same payload previously used for logging.

## 4. Invite Landing & Auth

- **Canonical accept URL:** `{FRONTEND_URL}/invite/[token]`.
- **Behavior:**
  - Unauthenticated: show token validation (org name, role, inviter). CTA: “Sign in to accept” → `/auth/login?redirect=/invite/{token}`. Option: “Sign up” → same redirect so after signup user returns to `/invite/{token}` and can accept.
  - Authenticated: show “Accept invitation” button. On accept, `POST /api/invitations/accept/{token}` with Bearer token. Response includes `requires_personal_setup`, `requires_hatch`.
- **Optional:** Pre-fill email on signup when the token is for an email invitation (validate token server-side and pass `email` to the signup page). Current flow allows “sign up then go to invite URL” without pre-fill.

## 5. Post-Accept Onboarding

- **Rep (`role === 'rep'`):** `requires_personal_setup === true` → redirect to `/onboarding/personal-setup` to complete goals, focus areas, outcomes. Then dashboard.
- **Hatch required:** `requires_hatch === true` → redirect to Hatch onboarding (e.g. `/hatch/onboarding` or existing Hatch flow). Then personal-setup if rep, then dashboard.
- **Manager (no personal setup):** No personal-setup step; redirect to dashboard or Hatch if `requires_hatch`.

Backend already returns `requires_personal_setup` and `requires_hatch` from `accept_invitation`; frontend should branch on these and redirect accordingly.

## 6. Flow Summary

| Step | Actor | Action |
|------|--------|--------|
| 1 | Owner/Admin/Manager | Opens Team Invitations (e.g. `/team/invite` or Hatch admin → redirects to `/team/invite`). |
| 2 | Owner/Admin/Manager | Submits emails + role (rep/manager) + optional “Require Hatch”. Backend checks paywall, creates `TeamInvitation`, sends email via Resend (or logs if no key). |
| 3 | Invitee | Receives email, clicks accept link → `{FRONTEND_URL}/invite/{token}`. |
| 4 | Frontend | Validates token (unauthenticated allowed), shows org name, role, inviter. Prompts sign in or sign up; redirect param = `/invite/{token}`. |
| 5 | Invitee | Signs in or signs up; returns to `/invite/{token}`. Clicks “Accept”. |
| 6 | Backend | `POST /api/invitations/accept/{token}` — assigns org + role, returns `requires_personal_setup`, `requires_hatch`. |
| 7 | Frontend | Redirects by response: personal-setup → `/onboarding/personal-setup`; Hatch → Hatch onboarding; else dashboard. |

## 7. Files Touched (Implementation)

- **Backend:** `app/config.py` (RESEND_API_KEY, EMAIL_FROM), `app/services/email_service.py` (send invite email), `app/features/invitations/service.py` (use email service + config FRONTEND_URL).
- **Frontend:** Invite landing at `app/invite/[token]/page.tsx`; ensure login/signup redirect back to `/invite/{token}`; after accept, redirect using `requires_personal_setup` and `requires_hatch` (already partially present; verify).
- **Docs:** This file; optional: add “Team invite flow” section or link in README.

## 8. Testing Checklist

- [ ] Send invite with `RESEND_API_KEY` set → email received, link works.
- [ ] Send invite with `RESEND_API_KEY` unset → no error, invite created, log line present.
- [ ] Open `/invite/{token}` unauthenticated → see org/role/inviter, sign in → return to same URL, accept → redirect to personal-setup or dashboard.
- [ ] Accept as rep → `requires_personal_setup` true, complete personal-setup then access dashboard.
- [ ] Accept with `hatch_required` → redirect to Hatch flow when implemented.
- [ ] RBAC: only owner/admin/manager can call send/list; rep cannot.

---

## 9. How to Test

You can test the flow **without sending real email**. No extra setup required.

### Test without real email (default)

1. **Backend:** Ensure `resend` is installed: `pip install -r requirements.txt`. Do **not** set `RESEND_API_KEY` in `.env`.
2. **Run backend** (e.g. `uvicorn app.main:app --reload`) and **frontend** (e.g. `npm run dev`).
3. **Send an invite:** Log in as owner/admin/manager → go to **Team Invitations** (`/team/invite`) → enter an email and role → Send. The invite is created; the backend logs something like:  
   `Invite email (not sent - RESEND_API_KEY unset): to=... url=...`
4. **Get the invite URL:** Copy the accept URL from the log (e.g. `http://localhost:3000/invite/xxxx`) or use **Shareable Invite Link** to create a link and copy it.
5. **Accept flow:** Open that URL in a browser (or incognito). You should see “You’re invited” with org name and role. Click **Sign In to Accept** → sign in (or sign up) → you are returned to the invite page → click **Accept Invitation** → you are redirected to personal-setup (rep) or dashboard (manager).

No email is sent; the invite and accept flow work the same.

### Test with real email

1. **Resend:** Sign up at [resend.com](https://resend.com), create an API key, and add to backend `.env`:  
   `RESEND_API_KEY=re_xxxx`  
   Optionally set `EMAIL_FROM=SalesNest Team <noreply@yourdomain.com>` (verified domain) or keep default `noreply@resend.dev` for testing.
2. Restart the backend, then send an invite as above. The invitee should receive the email; the link in the email is the same `/invite/{token}` flow.
