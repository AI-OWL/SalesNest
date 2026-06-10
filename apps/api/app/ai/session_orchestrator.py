"""
Session Orchestrator

Manages training session state, coordinates between frontend WebSocket,
AI provider, and database. Handles real-time transcript storage and audio recording.
"""

import asyncio
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from app.database import get_db_session
from app.features.personas.dto import PersonaResponse
from app.features.storage import StorageEngine
from app.prompts import PromptBuilder, PromptContext

from .base import AIProvider
from .emotion_keyword import get_emotion_instructions
from .emotional_voice_controller import EmotionalVoiceController, get_scenario_rules
from .openai_provider import OpenAIRealtimeProvider
from .prompt_generator import PersonaPromptGenerator

# Prospect hangup detection
_HANGUP_PHRASES = [
    "have a good",
    "take care",
    "gotta go",
    "got to go",
    "need to run",
    "need to go",
    "good luck",
    "bye",
    "goodbye",
    "nice talking",
    "thanks for calling",
    "appreciate the call",
    "not interested",
    "have a nice day",
]
_MAX_HANGUP_LENGTH = 80


class TranscriptEntry:
    """Single entry in the conversation transcript"""

    def __init__(
        self,
        role: str,  # "user" or "assistant"
        content: str,
        timestamp: Optional[datetime] = None,
        saved: bool = False,
    ):
        self.role = role
        self.content = content
        self.timestamp = timestamp or datetime.now()
        self.saved = saved  # Track if this entry has been saved to DB

    def to_dict(self) -> Dict[str, Any]:
        return {
            "role": self.role,
            "content": self.content,
            "timestamp": self.timestamp.isoformat(),
        }


class SessionOrchestrator:
    """
    Orchestrates a training session between user and AI persona.

    Responsibilities:
    - Connect to AI provider with persona prompt
    - Route audio between frontend and AI
    - Maintain real-time transcript
    - Save transcript to database
    - Track session metrics (duration, turn count, etc.)
    """

    def __init__(
        self,
        session_id: UUID,
        user_id: UUID,
        persona: PersonaResponse,
        openai_api_key: str,
        organization_id: Optional[UUID] = None,
        call_type: str = "playground",
        scouting_report=None,
        session_metadata: Optional[dict] = None,
    ):
        """
        Initialize session orchestrator.

        Args:
            session_id: UUID of the training session
            user_id: UUID of the user
            persona: Persona to roleplay
            openai_api_key: OpenAI API key for Realtime API
            organization_id: Optional org ID for seller context
            call_type: "train_on_lead" or "playground"
            scouting_report: Optional scouting report for lead-based sessions
        """
        self.session_id = session_id
        self.user_id = user_id
        self.persona = persona
        self.openai_api_key = openai_api_key
        self.organization_id = organization_id
        self.call_type = call_type
        self.scouting_report = scouting_report
        self.session_metadata = session_metadata or {}

        # AI Provider
        self.ai_provider: AIProvider = OpenAIRealtimeProvider(openai_api_key)

        # Session state
        self.is_active = False
        self.start_time: Optional[datetime] = None
        self.end_time: Optional[datetime] = None

        # Transcript
        self.transcript: List[TranscriptEntry] = []
        self.current_user_text = ""
        self.current_assistant_text = ""

        # Storage for audio files
        self.storage = StorageEngine()

        # Audio recording - accumulate user audio chunks for grading
        self.user_audio_chunks: List[bytes] = []
        self.audio_url: Optional[str] = None

        # Metrics
        self.turn_count = 0
        self.user_word_count = 0
        self.assistant_word_count = 0

        # Prompt builder + stored context for emotion re-renders
        self._prompt_builder = PromptBuilder()
        self._prompt_context: Optional[PromptContext] = None

        # Emotion triggers for conversational flow (set in start())
        self._base_system_prompt: Optional[str] = None
        self._emotion_controller: Optional[EmotionalVoiceController] = None
        self._greeting_triggered: bool = False
        self._prospect_hung_up: bool = False

    async def start(
        self,
        scenario: Optional[str] = None,
        voice: Optional[str] = None,
        defer_greeting: bool = False,
    ) -> None:
        """
        Start the training session and connect to AI.

        Args:
            scenario: Optional specific scenario context
            voice: Optional voice override
            defer_greeting: If True, skip the initial AI greeting (used for ringing flow)
        """
        if self.is_active:
            raise RuntimeError("Session already active")

        self.is_active = True
        self.start_time = datetime.now()

        # Build PromptContext for template rendering
        disc_type = getattr(self.persona, "disc_type", "D") or "D"
        personality_type_16 = getattr(self.persona, "personality_type_16", None)

        # Build seller context from organization if available
        seller_ctx = None
        if self.organization_id:
            try:
                seller_ctx = PromptBuilder.build_seller_context(self.organization_id)
            except Exception as e:
                print(f"[Session {self.session_id}] Could not load seller context: {e}")

        # Build prospect + scouting contexts
        prospect_ctx = PromptBuilder.build_prospect_from_persona(self.persona)
        scouting_ctx = PromptBuilder.build_scouting_context(self.scouting_report)

        self._prompt_context = PromptContext(
            call_type=self.call_type,
            prospect=prospect_ctx,
            disc_type=disc_type,
            personality_type_16=personality_type_16,
            seller=seller_ctx,
            scouting_report=scouting_ctx,
            current_emotion="neutral",
            scenario=scenario,
        )

        # Render system prompt via Jinja2 templates + shared training layers (role lock, Hatch digest)
        from app.prompts.voice.compose import compose_training_system_prompt

        self._base_system_prompt = self._prompt_builder.render(self._prompt_context)
        system_prompt = compose_training_system_prompt(
            self._base_system_prompt,
            self.session_metadata,
        )

        # Emotion controller: keyword, time-based, and sentiment triggers
        scenario_rules = get_scenario_rules(scenario) if scenario else []
        self._emotion_controller = EmotionalVoiceController(
            disc_type=disc_type,
            session_start_time=self.start_time,
            custom_rules=scenario_rules if scenario_rules else None,
        )
        print(
            f"[Session {self.session_id}] [Emotion] Controller active DISC={disc_type} "
            "(emotion will update on each user message; look for [Emotion] and User said: in logs)"
        )

        # Connect to AI provider
        await self.ai_provider.connect(
            system_prompt=system_prompt, voice=voice or "shimmer", temperature=0.8
        )

        # Update session status in database
        await self._update_session_status("in_progress")

        # Proactively start the conversation (bot speaks first) so the user doesn't have to say "hi"
        # When defer_greeting is True (playground ringing flow), skip this — it will be
        # triggered later via trigger_first_response() after the user "picks up".
        if not defer_greeting:
            await self._fire_greeting()

    async def _fire_greeting(self) -> None:
        """Send the initial AI greeting by injecting a context item and triggering a response."""
        if self._greeting_triggered:
            return
        self._greeting_triggered = True
        try:
            send_text = getattr(self.ai_provider, "send_text", None)
            if callable(send_text):
                print(f"[Session {self.session_id}] Firing initial greeting via send_text...")
                if self.call_type == "playground":
                    greet = (
                        "[The call is connected. You are the prospect/customer only. "
                        "The human user is the sales professional. "
                        "Speak a brief, natural first line in character — do not play the salesperson, "
                        "coach, or narrator.]"
                    )
                else:
                    greet = "[The prospect just picked up the phone. Greet them in character.]"
                await send_text(greet)
                print(f"[Session {self.session_id}] Greeting triggered successfully")
            else:
                create_response = getattr(self.ai_provider, "create_response", None)
                if callable(create_response):
                    print(
                        f"[Session {self.session_id}] Firing initial greeting via create_response..."
                    )
                    await create_response()
                    print(f"[Session {self.session_id}] Greeting triggered successfully")
        except Exception as e:
            print(f"[Session {self.session_id}] Greeting failed: {type(e).__name__}: {e}")
            import traceback

            traceback.print_exc()

    async def trigger_first_response(self) -> None:
        """Trigger the AI's first greeting. Called when user picks up (ringing flow)."""
        await self._fire_greeting()

    async def process_user_audio(self, audio_chunk: bytes) -> None:
        """
        Process audio from user and send to AI.

        Also accumulates audio chunks for later grading analysis.

        Args:
            audio_chunk: Raw PCM16 audio bytes from frontend (24kHz, mono, 16-bit)
        """
        if not self.is_active:
            raise RuntimeError("Session not active")

        # Store audio chunk for grading (only user audio, not AI responses)
        if len(audio_chunk) > 0:
            self.user_audio_chunks.append(audio_chunk)

        await self.ai_provider.send_audio(audio_chunk)

    async def get_ai_responses(self):
        """
        Get responses from AI (audio + transcript).

        Yields:
            Dict with response data
        """
        if not self.is_active:
            raise RuntimeError("Session not active")

        async for response in self.ai_provider.receive_audio():
            # Handle transcript updates
            if response["type"] == "transcript":
                await self._handle_transcript(response)

            yield response

            # After yielding the response, check if prospect hung up
            if self._prospect_hung_up:
                yield {"type": "prospect_hangup"}
                return

    async def interrupt(self) -> None:
        """
        Interrupt the AI's current response.
        """
        await self.ai_provider.interrupt()

    def _check_prospect_hangup(self, text: str) -> bool:
        """Check if the assistant's message is a natural call-ending goodbye."""
        if len(text) > _MAX_HANGUP_LENGTH:
            return False
        text_lower = text.lower().strip()
        return any(phrase in text_lower for phrase in _HANGUP_PHRASES)

    async def end(self) -> Dict[str, Any]:
        """
        End the session and save final state.

        Returns:
            Session summary with metrics
        """
        if not self.is_active:
            raise RuntimeError("Session not active")

        self.is_active = False
        self.end_time = datetime.now()

        # Disconnect from AI
        await self.ai_provider.disconnect()

        # Save any accumulated but not finalized transcript text
        if self.current_user_text.strip():
            entry = TranscriptEntry(role="user", content=self.current_user_text.strip())
            self.transcript.append(entry)
            self.current_user_text = ""

        if self.current_assistant_text.strip():
            entry = TranscriptEntry(role="assistant", content=self.current_assistant_text.strip())
            self.transcript.append(entry)
            self.current_assistant_text = ""

        # Save final transcript
        await self._save_transcript()

        # Save user audio for grading
        await self._save_user_audio()

        # Update session status and metrics
        duration_seconds = (self.end_time - self.start_time).total_seconds()
        await self._update_session_status("completed", duration_seconds=duration_seconds)

        # Return summary (include emotion trigger history if available)
        summary = {
            "session_id": str(self.session_id),
            "duration_seconds": duration_seconds,
            "turn_count": self.turn_count,
            "user_word_count": self.user_word_count,
            "assistant_word_count": self.assistant_word_count,
            "transcript_length": len(self.transcript),
            "audio_url": self.audio_url,
        }
        if self._emotion_controller:
            summary["emotion_summary"] = self._emotion_controller.get_emotion_summary()
        return summary

    async def abandon(self) -> None:
        """
        Abandon the session (user left without completing).
        """
        if not self.is_active:
            return

        self.is_active = False
        self.end_time = datetime.now()

        # Disconnect from AI
        if self.ai_provider.is_connected:
            await self.ai_provider.disconnect()

        # Save any accumulated but not finalized transcript text
        if self.current_user_text.strip():
            entry = TranscriptEntry(role="user", content=self.current_user_text.strip())
            self.transcript.append(entry)
            self.current_user_text = ""

        if self.current_assistant_text.strip():
            entry = TranscriptEntry(role="assistant", content=self.current_assistant_text.strip())
            self.transcript.append(entry)
            self.current_assistant_text = ""

        # Save what we have
        await self._save_transcript()
        await self._save_user_audio()  # Still save audio for partial analysis

        # If there's actual transcript content, mark as completed (user likely just closed the window)
        # Otherwise mark as abandoned (user left before any conversation happened)
        if len(self.transcript) > 0:
            duration_seconds = (
                (self.end_time - self.start_time).total_seconds() if self.start_time else 0
            )
            await self._update_session_status("completed", duration_seconds=duration_seconds)
        else:
            await self._update_session_status("abandoned")

    async def _save_user_audio(self) -> None:
        """
        Save accumulated user audio chunks to storage.

        Combines all PCM chunks into a single WAV file.
        Audio path is stored in session_metadata for later retrieval by grading.
        """
        if not self.user_audio_chunks:
            print(f"[Session {self.session_id}] No audio chunks to save")
            return

        try:
            # Save audio using storage engine
            self.audio_url = self.storage.save_session_audio(
                str(self.session_id), self.user_audio_chunks
            )

            if self.audio_url:
                print(f"[Session {self.session_id}] Saved user audio: {self.audio_url}")

                # Update session metadata with audio URL using SQLAlchemy
                from app.models import TrainingSession

                with get_db_session() as db:
                    session = (
                        db.query(TrainingSession)
                        .filter(TrainingSession.id == self.session_id)
                        .first()
                    )

                    if session:
                        # Store audio_url in session_metadata
                        metadata = session.session_metadata or {}
                        metadata["audio_url"] = self.audio_url
                        metadata["audio_chunks_count"] = len(self.user_audio_chunks)
                        session.session_metadata = metadata
                        session.updated_at = datetime.now()
            else:
                print(f"[Session {self.session_id}] No audio data to save")

        except Exception as e:
            print(f"[Session {self.session_id}] Error saving user audio: {e}")

    async def _handle_transcript(self, response: Dict[str, Any]) -> None:
        """
        Process transcript updates from AI.

        Accumulates streaming transcript chunks and saves complete messages.

        Args:
            response: Response dict with transcript data
        """
        role = response.get("role", "assistant")
        text = response.get("data", "")
        is_final = response.get("is_final", False)

        # Accumulate text for current speaker
        if role == "user":
            if text:
                self.current_user_text += text

            # User transcripts are always final/complete
            if is_final and self.current_user_text:
                user_text = self.current_user_text.strip()

                # Emotion triggers: check user input and update bot tone for next response
                if self._emotion_controller and self._prompt_context:
                    progress = min(100, (self.turn_count + 1) * 5)
                    current_before = self._emotion_controller.current_emotion
                    new_emotion = self._emotion_controller.check_emotion_change(
                        user_text, conversation_progress=progress
                    )
                    print(
                        f"[Session {self.session_id}] [Emotion] turn={self.turn_count + 1} progress={progress}% "
                        f"current={current_before} check_result={new_emotion!r} user_text={user_text[:40]!r}..."
                    )
                    if new_emotion:
                        self._emotion_controller.update_emotion(new_emotion, "trigger")
                        # Re-render full prompt with updated emotion via Jinja2 + shared training layers
                        from app.prompts.voice.compose import compose_training_system_prompt

                        updated_base = self._prompt_builder.render_emotion_update(
                            self._prompt_context, new_emotion
                        )
                        updated_prompt = compose_training_system_prompt(
                            updated_base,
                            self.session_metadata,
                        )
                        update_fn = getattr(self.ai_provider, "update_instructions", None)
                        if callable(update_fn):
                            await update_fn(updated_prompt)
                            print(
                                f"[Session {self.session_id}] [Emotion] Updated bot instructions to emotion={new_emotion!r}"
                            )
                        else:
                            print(
                                f"[Session {self.session_id}] [Emotion] Would switch to {new_emotion!r} but provider has no update_instructions"
                            )

                entry = TranscriptEntry(role="user", content=user_text)
                self.transcript.append(entry)
                self.user_word_count += len(user_text.split())
                self.turn_count += 1
                print(f"[Session {self.session_id}] User said: {user_text[:50]}...")
                self.current_user_text = ""
        else:
            # Assistant - accumulate streaming deltas
            if text:
                self.current_assistant_text += text

            # Save when we get the final signal
            if is_final and self.current_assistant_text:
                entry = TranscriptEntry(
                    role="assistant", content=self.current_assistant_text.strip()
                )
                self.transcript.append(entry)
                self.assistant_word_count += len(self.current_assistant_text.split())
                self.turn_count += 1
                print(
                    f"[Session {self.session_id}] Assistant said: {self.current_assistant_text[:50]}..."
                )

                # Check if prospect is hanging up
                if self._check_prospect_hangup(entry.content):
                    self._prospect_hung_up = True
                    print(
                        f"[Session {self.session_id}] Prospect hangup detected: {entry.content[:50]}"
                    )

                self.current_assistant_text = ""

        # Save to database periodically (every 4 complete turns)
        unsaved_count = len([e for e in self.transcript if not e.saved])
        if unsaved_count >= 4:
            await self._save_transcript()

    async def _save_transcript(self) -> None:
        """
        Save unsaved transcript entries to database.

        Each TranscriptEntry becomes a row in session_transcripts with:
        - speaker: "user" or "ai"
        - message: the content text
        - timestamp: when it was spoken
        """
        if not self.transcript:
            return

        try:
            from app.models import SessionTranscript

            # Only save entries that haven't been saved yet
            unsaved_entries = [e for e in self.transcript if not e.saved]

            if not unsaved_entries:
                return

            with get_db_session() as db:
                for entry in unsaved_entries:
                    # Map role to speaker format expected by model
                    speaker = "user" if entry.role == "user" else "ai"

                    new_row = SessionTranscript(
                        session_id=self.session_id,
                        speaker=speaker,
                        message=entry.content,
                        timestamp=entry.timestamp,
                    )
                    db.add(new_row)
                    entry.saved = True

            print(f"[Session {self.session_id}] Saved {len(unsaved_entries)} transcript entries")

        except Exception as e:
            print(f"Error saving transcript: {e}")

    async def _update_session_status(
        self, status: str, duration_seconds: Optional[float] = None
    ) -> None:
        """
        Update session status in database.

        Args:
            status: Session status (in_progress, completed, abandoned)
            duration_seconds: Optional session duration
        """
        try:
            from app.models import TrainingSession

            with get_db_session() as db:
                session = (
                    db.query(TrainingSession).filter(TrainingSession.id == self.session_id).first()
                )

                if session:
                    session.status = status
                    session.updated_at = datetime.now()

                    if status == "in_progress" and self.start_time:
                        session.started_at = self.start_time

                    if status in ["completed", "abandoned"] and self.end_time:
                        session.completed_at = self.end_time

                    if duration_seconds is not None:
                        session.duration_seconds = int(duration_seconds)

        except Exception as e:
            print(f"Error updating session status: {e}")

    def get_metrics(self) -> Dict[str, Any]:
        """
        Get current session metrics.

        Returns:
            Dict with session metrics
        """
        duration = None
        if self.start_time:
            end = self.end_time or datetime.now()
            duration = (end - self.start_time).total_seconds()

        return {
            "session_id": str(self.session_id),
            "is_active": self.is_active,
            "duration_seconds": duration,
            "turn_count": self.turn_count,
            "user_word_count": self.user_word_count,
            "assistant_word_count": self.assistant_word_count,
            "transcript_entries": len(self.transcript),
            "latency_ms": self.ai_provider.latency_ms,
        }
