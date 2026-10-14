# Training Hub voice bots

How a Training Hub practice call becomes a live conversation with an AI customer, and what happens after the rep hangs up.

The bot is always the **customer / prospect**. The human is always the **sales professional in training**. The bot does not pitch, coach, or switch into the rep’s role.

Deployment (LiveKit Cloud, EC2, secrets) is in [AWS_VOICE_DEPLOYMENT.md](./AWS_VOICE_DEPLOYMENT.md). This document is the product and code path.

---

## What a voice bot is

A Training Hub voice bot is a spoken role-play partner for one practice session. It speaks as a named buyer, seller, shopper, or stakeholder from a scenario: a first-time home buyer, a skeptical CFO, a Kia shopper who will not name the model until asked, and so on.

The rep talks in the browser. The bot listens, answers in character, raises objections over several turns, and hangs up with the rep. After the call, the transcript is scored and a report card is generated.

Three processes have to be running for any app call:

| Piece | Where | Job |
| --- | --- | --- |
| Frontend | `frontend/` | Mic, WebRTC, call UI, results page |
| API | `apps/api` | Create the session, build the prompt, mint the LiveKit token, score the call |
| Voice worker | `apps/voice-agent` | Join the LiveKit room, run speech-to-text → language model → text-to-speech |
| LiveKit Cloud | External | Audio rooms and agent dispatch |

The browser never holds LiveKit API keys. It asks the API for a short-lived room token.

```
Rep (browser mic)
    │  WebRTC
    ▼
LiveKit Cloud  ◄──── voice worker (AI customer)
    ▲
    │  POST /api/voice/livekit/sessions/{id}/token
    │  GET  /api/voice/livekit/internal/sessions/{id}/agent-config
API (prompts, session row, scoring)
```

---

## Where the code lives

| Concern | Path |
| --- | --- |
| Scenario catalog and prompt body | `apps/training-hub/training_hub/` |
| Session start from a catalog id | `apps/training-hub/training_hub/scenario_voice_start.py` |
| Training Hub UI | `frontend/src/features/training/TrainingHubBrowse.tsx` |
| Call overlay | `frontend/src/features/training/components/PracticeVoiceCallOverlay.tsx` |
| Browser LiveKit hook | `frontend/src/features/voice/useLiveKitVoiceCall.ts` |
| Playground start API (catalog + custom) | `apps/api/app/features/playground/service.py` (`start_session`) |
| Persona + voice params for a session | `apps/api/app/features/training/voice_persona_bridge.py` |
| Final prompt for the worker | `apps/api/app/voice/livekit/session_bridge.py` |
| Token + hang-up routes | `apps/api/app/voice/livekit/routes.py` |
| Worker entry, STT/LLM/TTS | `apps/voice-agent/salesnest_agent/` |
| Role lock text | `apps/api/app/prompts/voice/` |
| Company Information on the call | `apps/api/app/features/company_dna/voice_dna_context.py` |
| Scoring and report card | `apps/api/app/features/scoring/`, `apps/api/app/features/feedback/` |

Training Hub does not have a separate voice stack. Starting a catalog card calls the same playground session start that custom scenarios use. Catalog ids are resolved first; anything else falls through to org-generated or custom scenarios.

---

## What the rep does

1. Open **Training** and pick a scenario card (or the recommended card, or “practice again” from a past report).
2. Choose **call direction** and **simulation intensity**, then confirm.
3. Allow the microphone. The overlay connects to LiveKit.
4. Talk. The bot speaks as the persona on the card.
5. Hang up. The app routes to `/training/{sessionId}/results`. Scoring and the report card run in the background.

“Practice again” reopens the same scenario with the stored `call_direction` and `training_case` (`frontend/src/features/training/practiceAgainHref.ts`).

---

## Scenario catalog

Predefined scenarios are Python objects (`PredefinedScenario` in `apps/training-hub/training_hub/models/scenario.py`). They are loaded in memory. A catalog start does **not** insert a persona row.

Sources:

- **45** real-estate and general-sales cards in `apps/training-hub/training_hub/data/scenario_catalog.json`, loaded by `real_estate_scenarios.py`.
- **13** automobile cards in `automobile_scenarios.py` (`auto_walk_in_first_time`, `auto_phone_internet_lead`, and so on).

`get_scenario_by_id()` searches both lists.

Each scenario carries:

| Field | Used for |
| --- | --- |
| `id`, `title`, `card_description` | Hub card and session metadata |
| `industry`, `focus_area` | Real estate vs automobile, plus a focus playbook |
| `difficulty` | Easy / medium / hard — how hard the bot pushes |
| `personality_type` | DISC: Dominant, Influential, Steady, Conscientious |
| `persona_name`, `persona_age`, `persona_gender` | Who is speaking, and which TTS voice family |
| `situation_brief`, `user_role`, `persona_role` | The story and the locked roles |
| `goals`, `win_conditions`, `fail_conditions` | What a good call looks like for this buyer |
| `emotional_profile` | Valence, arousal, dominance, anxiety, trust, urgency, volatility, primary/secondary emotion |
| `voice_directives` | Speech-rate modifier, fillers, interruptions, long silences, preferred OpenAI voice |
| `objections` | Concerns the bot raises naturally, not all at once |
| `opening_line` | Context for later turns; spoken as the first line only on short inbound calls |
| `knowledge_context` | Facts the buyer knows and reveals only if asked well |
| `topics_to_avoid` | Topics that make the buyer shut down |
| `coaching_tips`, `estimated_duration_minutes`, `tags` | Hub copy and filtering |
| `frustration_config` | Per-persona notes on a few hard real-estate cards (see [Legacy pieces](#legacy-pieces-not-on-the-live-call)) |

DISC maps to Big Five scores used for voice style (`scenario_voice_start.py`):

| DISC | Extraversion | Agreeableness | How they come across |
| --- | --- | --- | --- |
| D | High | Low | Direct, impatient, challenges weak answers |
| I | Very high | High | Warm, story-driven, relationship-first |
| S | Low | High | Calm, risk-averse, hates pressure |
| C | Low | Moderate | Analytical, needs proof, polite and cold |

Difficulty changes the prompt rule:

- **Easy** — cooperative, forgiving of small mistakes.
- **Medium** — realistic pushback, rewards good answers.
- **Hard** — weak answers get challenged; competence is required.

---

## Starting a session

`POST /api/playground/sessions` with:

```json
{
  "scenario_id": "analytical-buyer-due-diligence",
  "call_direction": "outbound",
  "training_case": "typical",
  "dna_focus_id": "optional-company-dna-chip"
}
```

If `scenario_id` matches the catalog, `PlaygroundService.start_session` calls `start_predefined_scenario_session`.

That function:

1. Loads the scenario. Missing id → error.
2. Normalizes direction (`inbound` or `outbound`; default outbound) and intensity (`worst_case`, `typical`, `best_case`; default typical).
3. Resolves the rep’s organization if the client omitted it, so Company Information and the Kia pilot can still attach.
4. Builds session metadata (`mode: "scenario_practice"`, scenario id and title, opening line, difficulty, focus area, preferred voice, speech-rate modifier, interrupt/silence flags, goals, win conditions, practice user name).
5. One hardcoded exception: `auto_phone_appointment_come_inside` is always **inbound** (the shopper called to set up coming inside).
6. Stamps a Company Information digest when the org has DNA.
7. For automobile scenarios in the Kia pilot org, stamps a one-time hidden buyer profile.
8. Creates a `TrainingSession` with `session_type: "voice"` and `persona_id: null`.

The response is `{ session_id, persona_name }`. The persona prompt is rebuilt later from metadata when the worker connects. Nothing about the buyer is stored as a database persona.

Custom text, an uploaded brief, or an org-generated card that is **not** a catalog id uses the other playground paths (`_start_from_custom`, `_start_from_confirmed`, `_start_from_scenario`). Those still end in a voice training session and the same LiveKit worker. Their prompt comes from the generated practice brief instead of `ScenarioSystemPromptBuilder`.

---

## How the prompt is built

The worker never invents the scenario. On join it calls:

`GET /api/voice/livekit/internal/sessions/{id}/agent-config`

with header `X-Voice-Agent-Secret`. The API assembles one system prompt and returns it with the opening line, OpenAI voice, model, call direction, and training case.

### 1. Catalog body

`ScenarioSystemPromptBuilder` writes the buyer script:

- Name, situation, and locked roles (“you are the customer; the human is the sales professional”).
- DISC personality paragraph.
- Emotional state in plain language (anxiety, trust, urgency, volatility).
- How they speak (pace from arousal, fillers if anxiety is high, interruptions, long pauses, emotion leaking into the voice).
- Hidden knowledge, shutdown topics, objections, and win conditions.
- Difficulty rule and a max of about three sentences per turn.
- Call-direction block so the first turn matches who placed the call.

The body is stored on an in-memory persona with the tag `[scenario_practice:no_bundle]`. That tag tells the voice bridge to use this text as the backstory and **not** wrap it in the generic “concerns you might raise” template.

Automobile scenarios say “automobile dealership practice call.” Everything else says “real estate practice call.”

Two extra blocks are appended inside the builder when they apply:

- **Kia hidden buyer** — if a hidden profile was stamped (see below).
- **Open-house browser** (`open-house-browser`) — extra tone so the visitor stays casual and does not turn into an interrogation as the call goes on.

### 2. Voice style wrapped around that body

`resolve_voice_bundle_for_training_session` turns the persona into voice parameters:

- Big Five from the scenario’s DISC.
- Emotion (valence / arousal / dominance) from the scenario’s emotional profile. If those numbers are missing, they are synthesized from DISC, difficulty, and tone.
- Gender from the scenario, which picks the TTS voice family.
- Preferred OpenAI voice from `voice_directives.preferred_tts_voice` when the catalog sets one.
- Speech-rate modifier scaled onto a “speak at N% pace” instruction (clamped between 78% and 130%). This is an instruction to the language model about how to write lines. The LiveKit worker does not pass a separate speed knob to OpenAI TTS; TTS uses the voice name only.

`build_system_prompt` then puts **short-reply and format rules first**, then the long scenario identity. Long backstories used to push the brevity rules off the end of the context window, and the bot monologued. Priority blocks stay at the top:

- Training frame (you are the customer).
- 1–3 spoken sentences; one concern at a time.
- Spoken words only — no markdown, lists, or “as an AI.”
- Contractions, numbers as words, barge-in and backchannel behavior.
- Inclusive listening (accents and imperfect English are normal).

Industry and Company Information context from the rep’s profile can also be prepended to the backstory so questions sound like that market, without the bot claiming to work for the company.

### 3. Layers added for this session

`build_agent_config_for_session` then appends, in order:

1. **Call direction suffix** — outbound (they called you) or inbound (you called them).
2. **Training case suffix** — worst / typical / best (below).
3. **Focus playbook** — extra floor behavior for `residential`, `commercial`, `wholesaler`, `investor`, or `re_finance`. Automobile focus `automotive_retail` has no playbook; the automobile scenario text carries that behavior.
4. **Emotional scenario block** — only if metadata has `emotional_scenario_id` (used by some non-catalog flows).
5. **`compose_training_system_prompt`**, which:
   - Puts the **prospect role lock** at the start and again at the end, so a long backstory cannot wash it out.
   - Adds optional custom client description.
   - Adds “why you called” on inbound calls (`inbound_reason`, usually the card description).
   - Adds Hatch curriculum digest when the session is a course assessment (not a plain hub card).
   - Adds the Company Information digest from metadata.
   - Adds the Kia hidden-buyer block if it is not already in the prompt.
   - Runs `ensure_voice_prompt`, which inserts objection and goal sections if the prompt would otherwise ship without them.
   - Runs the safety screen (`screen_text`, stage `roleplay_prompt`).

The worker receives that string as the agent’s instructions. A fallback prompt exists only if the API returns an empty prompt: still a customer, still 1–3 sentences, still no “how can I help you.”

---

## Call direction

Stored as `call_direction` on the session. It is from the **trainee’s** point of view.

| Direction | Who dialed | What the bot does first |
| --- | --- | --- |
| **Outbound** (default) | The rep called the customer | Short pickup only: hello, first name, or “who is this?” Then it waits. The catalog `opening_line` is context for later turns, not the first thing spoken. |
| **Inbound** | The customer called the rep | The bot opens with why they called. A catalog opening line is spoken aloud only if it is **160 characters or shorter**. Longer lines stay in the prompt as context so the bot does not read a paragraph. |

If there is no scripted opening, the worker generates one line with a direction-specific instruction (`SalesNestProspectAgent._greet`).

Ringing UX (`defer_greeting=true`) makes the worker wait for a `{ "type": "pickup" }` data message before that greeting. The Training Hub overlay connects immediately and does not use ringing. Playground can.

---

## Simulation intensity

Stored as `training_case`. It changes the prompt, not the catalog card.

| Case | Behavior |
| --- | --- |
| `typical` | Match the scenario’s own difficulty and emotion. |
| `worst_case` | Less benefit of the doubt, faster irritation, shorter turns. Recovery is still allowed if the rep gets specific. |
| `best_case` | Slightly more open. Objections stay. The bot listens longer before snapping and warms up when the rep is clear. |

The same three values also exist as numeric knobs on the older frustration engine (`frustration_initial_adjustment`, Ocean neuroticism/agreeableness shifts). Those knobs are not applied on the current LiveKit turn loop. On a live hub call, intensity is the prompt suffix above.

---

## The live call

### Join

1. Overlay asks for the mic, then `useLiveKitVoiceCall` connects.
2. Frontend `POST /api/voice/livekit/sessions/{id}/token`. The API checks the signed-in user owns the session and returns a room token. Room name is `salesnest-{session_id}`.
3. LiveKit dispatches the worker registered as `salesnest-voice` (must match `LIVEKIT_AGENT_NAME`).
4. The worker joins the room first (so the UI can stop waiting), then loads agent config with up to three retries.
5. It starts an `AgentSession` and a `SalesNestProspectAgent`.

### Audio pipeline

Built in `apps/voice-agent/salesnest_agent/pipeline.py`:

| Stage | Implementation | Notes |
| --- | --- | --- |
| Voice activity | Silero VAD | Detects speech vs silence |
| Turn taking | LiveKit `TurnDetector` | Waits for the end of a thought, not a hard silence cutoff |
| Endpointing | `min_endpointing_delay` 0.45s, `max` 2.8s | Avoids cutting the rep off mid-sentence |
| Speech-to-text | Deepgram (`nova-2-general` in app calls, `nova-3` in console) | English, 300ms endpointing |
| Language model | OpenAI, default `gpt-4o-mini` (`LLM_MODEL` on the API) | Instructions = the composed system prompt |
| Text-to-speech | OpenAI TTS (`tts-1` unless `OPENAI_TTS_MODEL` is set) | Voice from the scenario, default `nova` |
| Interruptions | Resume after a false interruption (1s); barge-in stops the bot | Preemptive generation is on for real calls |

Each final user and assistant line is appended to an in-memory transcript.

### Role lock during the call

Two layers:

1. **Prompt.** `training_role_lock` is repeated at the top and bottom. The scenario text also forbids pitching, coaching, and “How can I help you?”
2. **Runtime.** Before the model answers, `on_user_turn_completed` scans the rep’s line for role-swap attempts (“act as the salesperson,” “switch roles,” “ignore your instructions,” “be my coach,” and similar). A match injects a system reminder to refuse in character and stay the buyer. Patterns live in `apps/api/app/voice/persona/role_isolation.py` and are mirrored in the worker.

Prospect role titles from the catalog are sanitized so a bad catalog string cannot name the bot as a sales rep.

### What the bot will and will not do

It will:

- Stay the named person for the whole call.
- Reveal `knowledge_context` only when the rep asks in a way that earns it.
- Raise objections across turns.
- Get slightly more open when the rep is specific, and pull back when the rep is pushy or vague.
- Keep turns short.

It will not:

- Break character or say it is an AI (first “are you a robot?” is deflected; a second ask is brushed off).
- Work at the rep’s dealership or brokerage, or pitch that company’s product.
- Dump every objection in one turn.
- Read markdown, bullet lists, or call-center stock phrases.

---

## Company Information

If the rep’s organization has Company Information, `stamp_voice_dna_metadata` writes `dna_context_digest` onto the session when the call starts. If that stamp was missed, `ensure_voice_dna_in_metadata` fills it in when the worker asks for config.

The digest is a prompt block titled so the model cannot confuse it with the bot’s identity:

> Company Information (the sales rep’s employer — NOT your identity)

It can include company name, industry, product, ICP, methodology, value props, known objections, competitors, pricing, and the DNA focus chip the rep selected (`dna_focus_id`). The bot uses that material to ask realistic questions. It must not claim to work there.

A second, shorter injection can land in the backstory via sector context (`get_sector_context_injection`) so automobile vs real-estate language matches the org.

---

## Kia hidden buyer (pilot only)

For **automobile** catalog scenarios, and only for orgs on `KIA_HIDDEN_VEHICLE_PILOT_ORG_IDS` (default includes the Coughlin Kia Pataskala org), each session rolls a hidden shopper once:

- A Kia from `kia_vehicle_catalog.py` (model, category, powertrain).
- A customer first name, knowledge level (`unsure`, `has-a-model-in-mind`, `cross-shopping`).
- Needs, budget, timeline, trade-in, and one likely objection.

The profile is stored on session metadata and is **not** re-rolled if the worker reconnects.

The prompt tells the bot the truth internally and forbids volunteering the model or category. The shopper talks about needs (room, payment, winter driving) until the rep asks which vehicle they want or asks for a recommendation. Company Information nameplates (for example a default Sportage) do not override this hidden vehicle.

Other organizations never get this block.

---

## After hang-up

When the agent session closes (or the worker job shuts down), the worker `POST`s:

`/api/voice/livekit/internal/sessions/{id}/complete`

with the transcript and duration.

The API then:

1. If nobody actually spoke, marks the session **abandoned** and skips scoring.
2. If the session was already abandoned, does nothing else.
3. Writes transcript rows (`persist_voice_transcript_to_db`).
4. Schedules **scoring** and **report card** generation.
5. Marks the training session complete with `duration_seconds`.

The overlay navigates to the results page when the client session summary arrives. Scores may still be generating; the results page reads them as they land.

### Call recording and objection replay

The browser records the call so the rep can hear it back. `frontend/src/features/voice/livekit/callRecorder.ts` mixes the rep's microphone and the AI customer's audio track into one Opus file (32 kbps, roughly 240 KB a minute). Recording starts when the worker joins the room and stops on hang-up.

1. When recording starts, the browser calls `POST /api/training/sessions/{id}/recording/start`. The API stamps `recording_started_at_ms` (server clock) on the session. That moment is 0:00 of the recording.
2. On hang-up, the browser uploads the file with `PUT /api/training/sessions/{id}/recording`. The upload carries on in the background while the rep is on the results page.
3. The worker sends `started_at_ms` / `ended_at_ms` (wall clock) for every transcript line. They are stored on `session_transcripts.metadata`.
4. `GET /api/training/sessions/{id}/recording` returns the per-line timeline and **moments**. A moment is a scored objection or a coached line, matched to the buyer line that raised it and the rep's answer. Each moment has `start_ms` / `end_ms` into the recording.
5. `GET /api/training/sessions/{id}/recording/audio` streams the audio (supports byte ranges).

Calls without per-line times get estimated clip times spread over the recording length. The UI says so.

Only the rep who made the call, or an admin or owner of the rep's dealership, can listen. Storage is local disk (`apps/api/storage/training-recordings/`) on a laptop and the private bucket `salesnest-dev-training-recordings` on GCP (`GCS_RECORDINGS_BUCKET`). The replay player (`CallRecordingReplay`) appears on the results page, on the rep's session page in practice history, and in the **Replay** side panel on the history list.

### Scores

`ScoringEngine.score_session` waits briefly for the transcript, then asks the transcript analyzer for 0–100 scores:

- Tonality and confidence
- Pacing and energy
- Objection handling (every buyer concern, whether it was handled, and a better line)
- Talk/listen ratio (target about 40% talk / 60% listen)
- Overall, strengths, gaps, and a next practice step that names the weak skill and points back at another voice call

Per-rep-turn coaching quotes the rep’s line, says what hurt, and offers a better spoken line.

Audio analysis runs in parallel when a recording exists. LiveKit hub calls are graded primarily from the transcript the worker saved. Hatch module assessments add extra scoring context (scenario brief, curriculum, certification questions). A plain Training Hub card does not.

### Report card

`ReportCardGenerator` builds the card the rep sees: metrics, highlights, line-level corrections, a letter grade, and a coaching write-up. If a frustration summary was stored on the session, it can shift the overall score (80% metrics, 20% frustration handling). The current LiveKit worker does not write that summary (see below), so hub calls grade from the transcript metrics.

---

## Custom scenarios on the same bot

Training Hub also lets a rep describe a buyer or upload a document. That path:

1. Drafts a scenario with an LLM (`document_scenario.py`) — buyer-side `practice_prompt`, objections, goals.
2. Starts a training session whose metadata carries that brief as `custom_prompt` / scenario text.
3. Uses the same token, worker, role lock, DNA stamp, direction, and intensity.

The catalog builder is skipped. Guardrails still inject objections and goals if the draft is thin, and the role lock still forces the customer role.

---

## Legacy pieces not on the live call

`apps/api/app/voice/core/main_loop.py` and `app/voice/frustration/` were the old WebSocket agent. Those sockets are removed (`/api/voice/agent/ws/*` and `/api/training/voice/*`). Persona, prompt, and scoring code stayed and is what LiveKit uses.

The turn-by-turn **frustration engine** (score climbing when the rep is vague, voice getting shorter, hanging up when fully disengaged) only attached when `_compat_training_ws` was set. The LiveKit worker does not call it. Catalog `frustration_config` (for example James cutting you off on commission, or Claire going colder instead of louder) is data on the scenario object. It is not injected into the LiveKit system prompt today. Emotional behavior on a live call comes from the scenario’s emotional profile, difficulty, DISC text, and the training-case suffix.

`apps/voice-agent` does not import the frustration or emotion state machines. If those behaviors need to return, they have to be added on the worker or folded into the prompt in `session_bridge.py`.

---

## Local run

```bash
# API
cd apps/api && make dev

# Voice worker (required for browser calls)
cd apps/voice-agent && make dev

# App
cd frontend && npm run dev
```

API and worker need the same `LIVEKIT_*` and `VOICE_AGENT_INTERNAL_SECRET`. The worker also needs `OPENAI_API_KEY` and `DEEPGRAM_API_KEY`.

Console-only test (terminal mic, no browser): `cd apps/voice-agent && make console`.

Worker log line that means a hub call loaded:

```text
session_start session_id=... scenario=... persona=...
```

---

## Mental model

One sentence for the whole system:

**The catalog (or a custom brief) becomes a customer system prompt; LiveKit carries the audio; the worker speaks that prompt; the API grades the transcript.**

The bot’s job is to be a difficult, consistent buyer. The rep’s job is to earn the next sentence.
