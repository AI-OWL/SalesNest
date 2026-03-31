# SalesNest Voice Pipeline — Frustration System Audit (Step 0)

This document records where the live voice loop runs and how an additive frustration layer can attach **without** removing or breaking existing OCEAN, persona bridge, WebSocket, or scenario flows.

## 1. Turn loop — transcript → LLM → TTS

**Entry:** `voice/core/main_loop.py`

- `handle_utterance(audio_np, session)` acquires `session.utterance_lock`, then `_handle_utterance_core`.
- **STT:** `DeepgramSTTClient.transcribe` → `transcript` string.
- **User transcript to client:** `send_transcript(session.ws, transcript, role="user")`.
- **Classification:** `UtteranceClassifier.classify(transcript, confidence, session)` routes to backchannels, errors, `close_conversation`, or full processing.
- **Full path:** `process_full_utterance(transcript, session, topic_change=False)`:
  - `session.history.add_user(transcript)` (or pivot variant).
  - `session.transition(State.PROCESSING)` + `send_state`.
  - **Thinking delay:** `await asyncio.sleep(session.voice_params.get("response_start_delay_ms", 0) / 1000.0)`.
  - **LLM:** `async for token in stream_llm(session.history.get(), session):` — messages are OpenAI-shaped `List[Dict[str,str]]` with system at index 0 from `ConversationHistory.get()`.
  - **TTS:** `TTSEngine.stream_sentence(clean, session)` per sentence; uses `session.voice_params` (e.g. `speech_rate`, `openai_voice`).
  - **Assistant turn persisted:** `session.history.add_assistant(clean_full)`, `send_transcript(..., role="assistant")`, `send_response_complete`.

**Variable names:** `transcript` (user text), `session`, `full_response`, `session.history`, `session.voice_params`, `session.ws`.

## 2. `voice_persona_bridge.prepare_human_agent_session`

**File:** `app/features/training/voice_persona_bridge.py`

- Validates JWT + `TrainingEngine.get_session(training_session_id)`.
- Resolves `PersonaEngine` persona or lead/generic fallback.
- `voice_persona_bundle` → `persona_voice` dict (`name`, `role`, `backstory`, …).
- `ocean_from_persona` → OCEAN dict.
- `get_all_voice_params_enhanced(ocean, emotion_profile, gender_result)` → **`voice_params`** (prosody, delays, fillers, etc.).
- **System prompt for LLM** is **not** returned as a separate string here; it is assembled in `compat_router` / `voice/core` via `build_system_prompt` + `ConversationHistory(system_prompt=...)`.
- **Session metadata** (from `ts.metadata`) includes **`scenario_id`** when `mode == "scenario_practice"` (see `training_hub.routes._session_metadata`).

**Additive hook:** return `scenario_id` / full `session_metadata` in the prep dict so `compat_router` can load `PredefinedScenario` + `frustration_config`.

## 3. `OCEANVoiceMapper` outputs (`voice/persona/ocean_mapper.py`)

`get_params()` returns a dict including:

- **Prosody:** `speech_rate` (% string), `pitch` (% string), `pitch_range`, `volume` (dB string)
- **Linguistic:** `filler_hesitation_per_min`, `filler_social_per_min`, `warmth_phrases`, `assertiveness`, `response_length`, …
- **Pacing:** `response_start_delay_ms`, `between_sentence_pause_ms`
- **Voice id:** `openai_voice`

*(Spec mentioned `hesitation_fillers_per_min` — codebase uses `filler_hesitation_per_min`.)*

## 4. `EmotionVoiceLayer` (`voice/persona/emotion_voice_layer.py`)

- **Function:** `apply_emotion_modulation(voice_params: Dict, emotion: Any, gender: Any) -> Dict`
- Returns a **deep copy** of `voice_params` with adjusted `speech_rate`, `pitch`, `volume`, fillers, etc.

Frustration deltas should be applied **after** OCEAN + emotion (e.g. merge into `session.voice_params` on each turn, from a stored baseline snapshot).

## 5. LLM streaming — no `StreamingLLMResponder` class

**File:** `voice/core/llm_client.py`

- **Public API:** `async def stream_llm(messages: List[Dict[str,str]], session) -> AsyncIterator[str]`
- Uses `messages` as passed; **no** persistent class holding `system_prompt`. The system prompt lives in **`ConversationHistory._system`**.
- **Additive change:** optional per-turn **suffix** appended to the **copy** of the first system message inside `stream_llm` (does not mutate `ConversationHistory` permanently).

## 6. Session transcript storage

- **In-memory:** `ConversationHistory` (`voice/memory/conversation_history.py`) — `_system` + turns; `get()` → messages for the API.
- **Persisted:** `persist_voice_transcript_to_db(training_session_id, history_messages)` in `voice_persona_bridge.py` writes `SessionTranscript` rows (`speaker` user/ai, `message`, `timestamp`, metadata).

**Shape for report:** `feedback.transcript_util` / training data expose turns with `role` / `text` (normalized for report generator).

## 7. Post-session report card

- **Generator:** `app/features/feedback/services/report_card_generator.py` — `generate(session_id, transcript, session_metadata, ...)`.
- **API:** `GET /api/training/sessions/{id}/report-card` returns JSON built from `SessionReportCard` + optional extras.
- **Additive:** load `frustration_summary` from `training_sessions.frustration_summary_json` and merge into the report payload; pass dict into `generate()` for scoring/highlights.

## 8. WebSocket protocol (training)

- **Path:** `/api/voice/agent/ws/{session_id}` — `voice/compat_router.py` + `JsonWebSocketAdapter`.
- **Client:** `frontend/src/store/voiceSessionStore.ts` dispatches on `message.type` (`ready`, `audio`, `transcript`, `response_complete`, `session_ended`, …).
- **Additive message types:** `frustration_update`, `call_lost` (JSON via `ws.send_json` on adapter).

---

## Implementation map

| Component | Location |
|-----------|----------|
| Frustration state / enums | `backend/voice/frustration/models.py` |
| Rule-based detector | `backend/voice/frustration/detector.py` |
| Injections + voice deltas | `backend/voice/frustration/engine.py` |
| Session attach + scenario resolution | `backend/voice/frustration/integration.py` |
| LLM per-turn suffix | `backend/voice/core/llm_client.py` (`stream_llm`) |
| Turn hook + persona turn record | `backend/voice/core/main_loop.py` |
| Training WS attach | `backend/voice/compat_router.py` |
| Scenario config | `backend/training_hub/models/scenario.py` + `real_estate_scenarios.py` |
| Persist summary | `training_sessions.frustration_summary_json` + compat `finally` |
| UI meter | `frontend/src/components/session/FrustrationMeter.tsx` + training page |
