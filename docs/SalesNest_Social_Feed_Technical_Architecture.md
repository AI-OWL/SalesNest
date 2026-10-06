# SalesNest Dealership Feed — Technical Architecture & Implementation Spec

Stack: Next.js (frontend), FastAPI (backend), Postgres (primary store), LLM-based agents for content safety and summarization, existing notification service (extended, not replaced).

This document covers: system architecture, data model, the LLM/agent pipeline for content safety, the follow/notification wiring, and implementation sequencing.

---

## 1. SCOPE RECAP (what we are and are not building)

**Building:** a scoped, per-dealership (or per-owner-network, configurable) feed where reps/managers can post scenarios, lessons, and recognition moments; follow each other; comment/react; and receive notifications tied to this activity — layered on top of the existing recognition rules from the reward/recognition spec (positive-by-default public visibility, struggling/negative signals stay private and manager-only).

**Not building:** a performance leaderboard replacement, a place where raw scores or struggling-rep data surfaces, or an open-ended social network — this is a scoped, moderated, workplace feed, not Twitter itself. Treat every design decision below against that boundary.

---

## 2. HIGH-LEVEL ARCHITECTURE

```
┌─────────────────────────────┐
│ Next.js (App Router)        │
│ - Feed UI, composer, thread │
│ - Follow/profile UI         │
│ - Notification bell/center  │
└──────────────┬──────────────┘
               │ REST/GraphQL (your existing API convention)
┌──────────────▼──────────────┐
│ FastAPI — Feed Service       │
│ - Posts, comments, follows   │
│ - Reactions, mentions/tags   │
└───────┬──────────────┬──────┘
        │              │
        ▼              ▼
┌───────────────┐ ┌─────────────────────────┐
│ Postgres       │ │ Content Safety Pipeline │
│ (feed schema)  │ │ (LLM agent, async)      │
└───────┬───────┘ └───────────┬─────────────┘
        │                      │
        ▼                      ▼
┌─────────────────────────────────────────┐
│ Existing Notification Service (extended) │
│ - Event bus → rules engine → delivery    │
└─────────────────────────────────────────┘
```

The Feed Service is a new FastAPI module, but it reuses your existing notification service (from the earlier notification spec) rather than building a second one — feed events just become new event types published to the same event bus.

---

## 3. DATA MODEL

### 3.1 Core feed tables

```sql
-- A post: a scenario, lesson, recognition moment, or win
posts
  id                UUID PK
  author_id         FK -> users
  org_scope_id      FK -> organization/location (enforces dealership-level or network-level scoping)
  post_type         ENUM('lesson', 'win', 'question', 'recognition')
  raw_text          TEXT           -- original input before safety pipeline
  sanitized_text    TEXT           -- after PII/deal-detail stripping (see §4)
  media_urls        TEXT[]         -- photos/videos, stored via existing media upload service
  linked_deal_id    FK -> crm_deals, NULLABLE  -- internal only, NEVER rendered to other users directly
  visibility        ENUM('location', 'network')  -- scoping control, set by org config + author choice within allowed bounds
  safety_status      ENUM('pending', 'approved', 'flagged', 'rejected')
  created_at, updated_at

comments
  id, post_id FK, author_id FK, raw_text, sanitized_text,
  safety_status, created_at

reactions
  id, post_id FK, user_id FK, reaction_type ENUM('helpful','celebrate','insightful'), created_at
  -- deliberately NOT a generic "like" count race — reaction types reinforce learning/recognition framing, not popularity

mentions
  id, post_id_or_comment_id, mentioned_user_id, created_at

follows
  follower_id FK -> users, followee_id FK -> users, created_at
  PRIMARY KEY (follower_id, followee_id)

recognitions
  id, given_by (manager/owner/admin user_id), given_to (rep user_id),
  reason_tag ENUM('closed_deal','tough_save','milestone','peer_nominated', ...),
  linked_deal_id NULLABLE, points_awarded, created_at
  -- this is the XP/appraisal layer — intentionally separate from posts/comments (per the recognition spec)
```

**Key design decision:** `recognitions` is its own table, not a reaction type on a post. This keeps the "appraisal/XP" mechanic (owner/manager giving recognition) structurally separate from open social content, so XP can't be gamed by posting a lot, only by being explicitly recognized for a real, tagged reason.

### 3.2 Why `linked_deal_id` is nullable and never directly rendered
A post can reference a real deal internally (for the author's own record, and to allow the safety pipeline to check for leaked deal details), but the UI never displays the raw CRM deal — only the sanitized text the author wrote, after it passes the safety pipeline in §4. This enforces the confidentiality boundary from the earlier spec at the data-access layer, not just as a UI convention.

---

## 4. CONTENT SAFETY PIPELINE (this is where the LLM/agent work lives)

Every post and comment runs through this pipeline asynchronously before `safety_status` flips to `approved` and it becomes visible to anyone but the author.

### 4.1 Pipeline stages

```
raw_text + media
      │
      ▼
Stage 1 — Deterministic PII/entity scrub (fast, non-LLM)
  - Regex/NER for emails, phone numbers, exact dollar figures tied to a linked deal,
    company names matched against the org's actual CRM account list
      │
      ▼
Stage 2 — LLM safety/classification agent (async, few-second latency acceptable)
  - Input: sanitized text from Stage 1 + post_type + org policy config
  - Tasks:
      a) Confirm no remaining client-identifying detail slipped past regex
         (e.g., a distinctive deal story that's identifiable even without a name)
      b) Classify tone: is this constructive/educational, or does it target/mock
         a specific struggling colleague?
      c) Flag anything that reads as harassment, discrimination, or inappropriate
         media content
  - Output: safety_status = approved | flagged | rejected, plus a short reason code
      │
      ▼
Stage 3 — Human review queue (only for 'flagged', not 'rejected' or 'approved')
  - 'rejected' (clear policy violation, e.g. explicit client PII, harassment) -> blocked immediately, author notified
  - 'flagged' (ambiguous, e.g. unclear if identifying) -> routed to a manager/admin review queue
  - 'approved' -> goes live, publishes a feed event to the notification system
```

### 4.2 LLM agent prompt structure (conceptual, not literal code)
The Stage 2 agent should be run with a tightly scoped system prompt, not a general-purpose chat completion:

```
System role: You are a content safety classifier for an internal workplace feed.
You are NOT a conversational assistant and must not generate content, only classify it.

Input: {sanitized_post_text}, {post_type}, {org_confidentiality_policy}

Classify strictly as JSON:
{
  "contains_possible_client_identifier": true/false,
  "tone_classification": "constructive" | "neutral" | "targeting_individual" | "inappropriate",
  "recommended_status": "approved" | "flagged" | "rejected",
  "reason": "<one short sentence>"
}
```
Keep this agent single-purpose and auditable — log every classification with the input/output pair so false positives/negatives can be reviewed and the prompt iterated on, same as the feedback loop pattern from the notification spec.

### 4.3 Why async, not blocking
Posting should feel instant to the rep (good for engagement/retention), so: the post is created immediately with `safety_status = pending` and is visible only to the author until approved. Approval typically completes within seconds, so the UX is "post appears live almost immediately," with a rare delayed/flagged state handled gracefully (see §6 UI notes).

---

## 5. FOLLOW SYSTEM & NOTIFICATION WIRING

### 5.1 Follow mechanics
- Any rep/manager can follow any other user within their allowed `org_scope_id` (location-only or network-wide, per org config, mirroring the `visibility` field on posts).
- Following is one-directional (like Twitter), not a mutual-connection model — keeps it lightweight.
- Default: new reps auto-follow their own manager and the top N most-recognized reps in their location (seeds engagement on day one instead of an empty feed).

### 5.2 Event types published to the existing notification event bus
Extend the event bus from the earlier notification spec with these new event types — do not build a second notification pipeline:

| Event | Trigger | Who gets notified | Channel (default) |
|---|---|---|---|
| `post.published` | A followed user's post passes safety and goes live | Followers | In-app, batched (not instant push) |
| `post.mentioned` | A user is @-mentioned in a post/comment | Mentioned user | Push + in-app |
| `comment.on_your_post` | Someone comments on your post | Post author | In-app, batched hourly unless high-activity |
| `recognition.received` | A manager/owner logs a recognition for a rep | That rep | Push (this one matters — treat like the momentum notification from the notification spec) |
| `post.flagged_needs_review` | Safety pipeline flags a post | Managers/admins in that org scope | In-app + email (operational, not social) |

### 5.3 Applying the anti-fatigue rules from the existing notification spec
This is important — a social feed is exactly the kind of feature that can spam people if you don't apply the same caps already designed:
- `post.published` notifications should batch (e.g., "3 people you follow posted today") rather than firing one push per post.
- `recognition.received` is high-value and low-frequency — always send immediately, never batch.
- Respect the same daily cap and working-hours rules already defined — feed activity competes for the same notification budget as deal-prep nudges, and pre-call prep nudges should always win that priority contest.

---

## 6. FRONTEND IMPLEMENTATION (Next.js)

### 6.1 Key routes/components
```
/app/feed/page.tsx                -- main feed, scoped by org_scope_id from session
/app/feed/[postId]/page.tsx       -- thread view (post + comments)
/app/feed/compose/                -- composer modal/page
/app/profile/[userId]/page.tsx    -- a rep's public profile: posts, recognitions received, follow button
/components/feed/PostCard.tsx
/components/feed/Composer.tsx
/components/feed/ReactionBar.tsx  -- helpful/celebrate/insightful only, no raw "like count" vanity metric
/components/notifications/NotificationCenter.tsx  -- extend existing component with new event types from §5.2
```

### 6.2 Composer UX notes
- Before submit, client-side show a lightweight reminder: "Don't include client names, exact pricing, or identifying details — we'll flag posts that do." This sets expectations before the async safety check, reducing flagged-post friction.
- After submit: optimistic UI shows the post as live immediately (status: "posting..."), swapping to fully "live" once Stage 2 approval completes (usually seconds). If `flagged`, show the author a private notice: "Your post is under quick review before it's visible to others" rather than silently hiding it with no explanation.

### 6.3 Profile page — recognition display rules
Per the recognition spec: show `recognitions` (positive, tagged, manager/owner-given) prominently. Do NOT show raw scores, pass/fail history, or anything from the Track A/B scoring system on a public profile — profiles in this feed are about contribution and recognition, not a leaked performance dashboard. Keep those two systems visually and architecturally separate.

---

## 7. BACKEND IMPLEMENTATION (FastAPI)

### 7.1 Key endpoints
```
POST   /feed/posts                  -- create post (status=pending immediately)
GET    /feed/posts?scope=location    -- paginated feed, scoped by org
GET    /feed/posts/{id}
POST   /feed/posts/{id}/comments
POST   /feed/posts/{id}/reactions
POST   /users/{id}/follow
DELETE /users/{id}/follow
GET    /users/{id}/recognitions
POST   /recognitions                 -- manager/owner only, tagged reason required (not freeform)
```

### 7.2 Safety pipeline as an async worker
Implement Stage 1 (deterministic scrub) inline in the request handler (fast, no LLM call needed) so `sanitized_text` is stored immediately. Implement Stage 2 (LLM classification) as a background task (e.g., existing job queue — Celery/RQ/whatever this codebase already uses for async work) that updates `safety_status` on completion and publishes the `post.published` event only once approved.

### 7.3 Enforcing visibility scope at the query layer, not just the UI
`GET /feed/posts` must filter by `org_scope_id` server-side based on the requesting user's actual org membership — never rely on the frontend to only request the "right" scope. This is a standard multi-tenancy rule but worth stating explicitly given the sensitivity of dealership-level separation discussed earlier.

---

## 8. MODERATION TOOLING (for managers/admins)

```
/app/admin/moderation/page.tsx   -- queue of 'flagged' posts/comments for this org scope
```
- Simple approve/reject actions, with reject requiring a one-line reason (stored for audit and for retraining/tuning the Stage 2 prompt over time).
- Track moderation turnaround time as an internal metric — a flagged post sitting unreviewed for days defeats the "feels instant" goal from §4.3.

---

## 9. ANALYTICS TO TRACK (feed health, not individual performance)

Keep these aggregate and feed-health oriented, consistent with the "don't expose individual struggle" rule:
- Posts per week per location (engagement health)
- % of posts flagged/rejected (safety pipeline tuning signal, and a proxy for whether confidentiality guidance is landing)
- Follow graph density (are people actually connecting, or is it one-way broadcasting from a few top reps)
- Recognition distribution — flag if recognition is concentrated on very few people repeatedly, which risks the "favoritism" perception raised earlier; surface this to org admins as a fairness check, not to individual reps

---

## 10. BUILD SEQUENCING

1. **Phase 1:** Data model + basic post/comment/follow CRUD, Stage 1 deterministic scrub only (no LLM yet), manual-only moderation queue for everything. Ship to one pilot location.
2. **Phase 2:** Add Stage 2 LLM classification, move most posts to auto-approve, moderation queue only for genuinely flagged items.
3. **Phase 3:** Wire into the existing notification event bus (post.published, mentions, recognition.received) with anti-fatigue batching rules applied.
4. **Phase 4:** Recognition table + manager/owner-facing recognition-giving UI, tied to tagged reasons (not freeform praise) to keep it structured and auditable.
5. **Phase 5:** Analytics dashboard (§9) for admins, plus prompt-tuning iteration on the Stage 2 classifier based on real flagged/rejected data from Phases 1-4.

---

## 11. ACCEPTANCE CHECKLIST

- [ ] Posts are scoped server-side by `org_scope_id`; frontend scoping is never trusted as the only control
- [ ] No raw CRM deal data or client-identifying detail is ever rendered directly from `linked_deal_id` — only sanitized author text
- [ ] Stage 1 deterministic scrub runs synchronously before any content is stored as visible-pending
- [ ] Stage 2 LLM classifier is single-purpose (classification only), logged, and auditable — not a general chat completion
- [ ] `recognitions` table and UI are structurally separate from `posts`/`reactions` — XP/appraisal cannot be earned just by posting
- [ ] No raw performance scores, pass/fail history, or Track A/B scoring data ever appears on a public profile or feed post
- [ ] Notification events for the feed reuse the existing event bus and respect existing anti-fatigue caps and priority (pre-call nudges outrank feed noise)
- [ ] Flagged posts are routed to a human moderation queue with turnaround tracked, not silently buried
- [ ] Recognition distribution is monitored for concentration/favoritism and surfaced to admins
