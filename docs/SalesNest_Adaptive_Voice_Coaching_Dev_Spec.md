# Adaptive Voice & Delivery Coaching — End-to-End Development Spec

Audience: senior fullstack engineer implementing this feature. This document covers architecture, data model, the math behind scoring, the hard safety rules, and how it surfaces to each user role.

---

## 1. THE CORE PRINCIPLE (read before building anything)

Everything in this system splits into exactly two tracks. This split is the single most important architectural decision in this entire feature, and it must be enforced at the data model level, not just in the UI.

- **Track A — Skill signals.** Tied to what the rep *did* on the call (filler words, interruptions, pacing on key moments, objection handling). These can be scored, ranked, and shown on a leaderboard.
- **Track B — Style signals.** Tied to how the rep *naturally talks* (baseline pace, pitch range, energy level). These are used ONLY to select which coaching message to show. They must never produce a score, a rank, a pass/fail input, or a field a manager can sort/filter by.

**Hard rule enforced in the schema:** Track B fields live in a separate table with no foreign key relationship to anything used in scoring, leaderboard, or pass/fail logic. This is a deliberate technical barrier, not just a convention — it should be structurally difficult for a future engineer to accidentally wire a style field into a score calculation.

---

## 2. SYSTEM ARCHITECTURE OVERVIEW

```
Call audio (Practice or live capture)
        │
        ▼
Speech-to-text + audio feature extraction (existing voice pipeline)
        │
        ├──► Transcript ──► Content/Skill Analysis ─────► Track A store
        │                                                      │
        └──► Raw audio features (pace, pitch, volume, pauses)  │
                        │                                      │
                        ▼                                      │
              Style Profile Builder (rolling, per rep) ──► Track B store
                        │                                      │
                        ▼                                      ▼
              Coaching Message Selector ◄──────────────────────┘
                        │
                        ▼
              Role-specific rendering (Rep / Manager / Owner views)
```

Key point: the Style Profile Builder reads audio features, but its only output is a *style tag* used to pick a coaching template — it never writes into any table that scoring, leaderboard, or Hatch pass/fail logic reads from.

---

## 3. DATA MODEL

### 3.1 Track A — Skill Events (existing-style table, extend don't replace)
```
skill_events
  id
  rep_id
  session_id (practice call or live capture)
  event_type        -- e.g. 'filler_word', 'interruption', 'objection_handled', 'pacing_on_price'
  timestamp_in_call
  severity_or_value  -- numeric, used in scoring
  deal_id (nullable, FK to CRM deal if linked)
  created_at
```
This table feeds the existing score/leaderboard/pass-fail systems. Nothing new here conceptually — just make sure delivery-specific skill events (filler words, interruptions, trailing volume at key moments) are captured alongside the content-based ones you likely already have.

### 3.2 Track B — Style Profile (new, isolated table)
```
rep_style_profile
  rep_id (PK)
  baseline_wpm                -- rolling average words per minute, computed only from the rep's OWN last N calls
  baseline_pitch_range
  baseline_energy_level       -- derived composite, e.g. low/medium/high
  baseline_pause_tendency     -- how long they naturally pause after being asked a question
  sample_count                -- how many calls this baseline is built from
  last_updated
  confidence_level            -- low/medium/high, based on sample_count (see §5)
```
No foreign keys into skill_events, scores, leaderboard, or Hatch pass/fail tables. This table is read only by the Coaching Message Selector (§4) and is never joined into any manager/owner analytics query that produces a rankable number.

### 3.3 Coaching Message Log (for the feedback loop in §7)
```
coaching_messages_shown
  id
  rep_id
  session_id
  message_template_id
  style_tag_used          -- which style profile value triggered this template
  shown_at
  rep_marked_helpful (nullable bool, optional lightweight feedback)
```

---

## 4. HOW SCORING WORKS WITHOUT MIXING THE TWO TRACKS

### 4.1 Skill score calculation (Track A) — unaffected by personality
This is a normal, auditable scoring function. Example simplified formula for one call:

```
call_score = weighted_sum(
    content_score,          -- did they cover discovery, objections, close (existing logic)
    delivery_skill_score    -- filler word rate, interruption count, trailing-volume flags
)
```

`delivery_skill_score` should be computed the same way for every rep, using fixed, defensible thresholds — not relative to the rep's own baseline. Example:
- Filler word rate above X per minute → flagged, regardless of who's talking
- Interrupting the prospect more than Y times → flagged, regardless of who's talking
- Volume dropping below a measurable floor in the final 10 seconds of the pitch → flagged, regardless of who's talking

**Why fixed thresholds, not personalized ones, for Track A:** if you personalize the *score*, you're grading people on a curve based on their own personality, which (a) makes the score meaningless for comparison/leaderboard purposes and (b) is the exact mixing of style and skill this architecture is built to prevent. Keep Track A objective and universal.

### 4.2 Style profile calculation (Track B) — purely descriptive, never a score
```
baseline_wpm = rolling_average(rep's own last N calls' wpm)
baseline_energy_level = categorize(pitch_range, volume_variance) into low/medium/high
```
This is just describing how the rep naturally sounds — there is no "good" or "bad" value here. A fast talker and a slow talker have equally valid baselines. This step produces a *tag*, not a *grade*.

### 4.3 The Coaching Message Selector — where the two tracks meet, safely
This is the only place Track A and Track B are read together, and only to pick which phrasing of a message to show — never to alter the underlying score.

```
if skill_event == 'trailing_volume_on_close':
    if rep_style.baseline_energy_level == 'low':
        message = "Your calm tone builds trust — just keep that same energy through
                   to your very last line, it tends to fade near the end."
    elif rep_style.baseline_energy_level == 'high':
        message = "You bring great energy — make sure it carries all the way to
                   the close instead of dropping off at the end."
    else:
        message = "Your volume drops near the end of your close — try keeping it
                   steady through your last sentence."
```

Notice: the *underlying flagged event* (`trailing_volume_on_close`) and its contribution to the score is identical regardless of style. Only the *coaching sentence* changes. This is the entire safety model in one example — memorize this pattern, it repeats everywhere in this feature.

---

## 5. HANDLING LOW-CONFIDENCE DATA (new reps, thin history)

Do not build a style profile from a single call — early data is noisy and could mislabel someone.

```
confidence_level = 
  'low'    if sample_count < 5
  'medium' if 5 <= sample_count < 15
  'high'   if sample_count >= 15
```
- **Low confidence:** Coaching Message Selector falls back to the universal/default message (no personalization), rather than guessing a style from too little data.
- **Medium/high confidence:** personalized message templates are used as in §4.3.

This also directly prevents a related failure mode: a rep having one unusually fast or slow call (because they were rushed, or tired, or the prospect was difficult) getting permanently tagged based on an outlier.

---

## 6. SAFETY GUARDRAILS (non-negotiable, build these as hard constraints, not guidelines)

1. **No style field is ever exposed in any manager or owner UI, API response, export, or analytics query.** Enforce this at the API layer: the `rep_style_profile` table should not be joinable from any manager/owner-facing endpoint. If a future feature needs it, that requires a deliberate new review, not an accidental join.
2. **No style value ever modifies a score, a leaderboard rank, or a Hatch pass/fail outcome.** Code review checklist item: any PR that touches `skill_events` or scoring logic must confirm it does not read from `rep_style_profile`.
3. **No personality "type" labels are ever generated or stored.** Do not build toward DISC-style labels (the kind used for the AI prospect's personality) applied to real reps — the prospect can have a personality type because it's a fictional training character; a real rep must never be typed this way. Store only raw descriptive values (wpm, pitch range, energy level as a tag used solely for message selection) — never a labeled "personality category" field attached to a real person.
4. **Exclude signals correlated with protected characteristics.** Before shipping, explicitly test whether pace/pitch/energy scoring flags correlate with accent, non-native English speakers, or known speech-pattern differences (e.g., neurodivergent speech patterns). If correlation shows up, that signal must be removed from Track A (skill scoring) entirely — it can, at most, inform a Track B coaching tone, never a score.
5. **Legal/compliance review gate.** This feature does not ship to any customer until legal has reviewed the specific signals in use, particularly for customers in regulated industries (insurance, financial services) or jurisdictions with biometric/voice data regulations (e.g., Illinois BIPA-style laws in the US, GDPR considerations in the EU). Voice-derived data can qualify as biometric data in some jurisdictions — confirm consent and data handling requirements per region before enabling.
6. **Rep-facing transparency.** Reps should be able to see their own style profile description in plain language ("you tend to talk at X pace") and should have a way to flag "this doesn't sound like me" — feed that signal back into the confidence/recalibration logic rather than ignoring it.

---

## 7. FEEDBACK LOOP (make this a living system, not a one-time build)

Track two things over time, per message template:
- **Shown vs. acted on** — did the rep's next relevant call show improvement on that specific flagged behavior after seeing the message
- **Rep-reported helpfulness** — optional lightweight thumbs up/down on the coaching tip itself

Use this to retire or rewrite message templates that aren't actually helping, the same way you'd retire an underperforming notification template. This closes the loop so "adaptive coaching" doesn't mean "we guessed once and stopped checking."

---

## 8. HOW THIS SURFACES PER ROLE

### Rep view
Plain language only, framed as advice about the call, never about them as a person:
> "Nice energy today. One thing — your volume tends to dip right at the close. Keep it steady through your last line and it'll land stronger."

No mention of "style profile," "personality," "baseline," or any internal term. The rep should never see a technical label.

### Manager view
Managers see **skill flags only** (Track A), described in plain language, with the coaching tip the rep already received shown for context — but never the rep's underlying style profile or any personality-adjacent label:
> "Mike's volume drops near the end of his pitch — flagged on 4 of his last 6 calls. He's already gotten a tip on this; might be worth a quick mention in your 1:1."

### Owner view
Aggregate skill patterns only, same as discussed in the KPI spec — e.g., "trailing volume at close" as a team-wide or location-wide trend if it's common — never individual style data, never a personality distribution chart.

---

## 9. BUILD SEQUENCING (recommended order)

1. **Phase 1 — Track A only.** Ship fixed-threshold delivery skill flags (filler words, interruptions, trailing volume at key moments) with universal, non-personalized coaching messages. This alone is valuable and carries none of the personality-profiling risk.
2. **Phase 2 — Build the Style Profile table silently.** Start collecting `rep_style_profile` data in the background without using it for anything yet. Let confidence levels build up.
3. **Phase 3 — Legal/compliance review.** Before turning on any personalized messaging, get the explicit review from §6 point 5.
4. **Phase 4 — Turn on the Coaching Message Selector** for medium/high-confidence reps only, with the universal fallback still active for everyone else.
5. **Phase 5 — Feedback loop instrumentation**, then iterate on message templates based on real helpfulness data.

Do not skip straight to Phase 4 — shipping personalization before the guardrails and legal review in Phases 1-3 are solid is exactly how this feature turns into the privacy/fairness problem flagged earlier in this conversation.

---

## 10. ACCEPTANCE CHECKLIST

- [ ] `rep_style_profile` table has zero foreign keys into scoring, leaderboard, or Hatch pass/fail tables
- [ ] No API endpoint accessible to Manager or Owner roles returns any field from `rep_style_profile`
- [ ] Delivery skill scoring (Track A) uses fixed universal thresholds, not per-rep personalized thresholds
- [ ] Style profile requires minimum sample count before being used for message personalization (confidence gating)
- [ ] No personality "type" or category label is stored anywhere for a real rep
- [ ] Bias testing completed: delivery skill flags checked against accent/non-native speaker/speech-pattern correlation before launch
- [ ] Legal/compliance sign-off obtained before enabling personalized coaching for any customer
- [ ] Reps can view their own style description in plain language and flag it as inaccurate
- [ ] Feedback loop (shown vs. improved, helpfulness rating) is instrumented from day one of Phase 4
- [ ] All rep/manager/owner-facing copy uses plain language — no "profile," "personality," "baseline," or technical terms exposed in the UI
