"""
OpenAI Realtime API Provider

Implements voice-to-voice conversation using OpenAI's Realtime API.
Documentation: https://platform.openai.com/docs/guides/realtime
"""

import asyncio
import base64
import json
from datetime import datetime
from typing import Any, AsyncIterator, Dict, Optional

import websockets

from .base import AIProvider
from .interruption_analyzer import should_interrupt_ai


def _extract_user_transcript_from_item(item: Dict[str, Any]) -> Optional[str]:
    """
    Extract user transcript from a conversation item (e.g. from conversation.item.done).
    Handles input_text and input_audio (with transcript after ASR).
    """
    content = item.get("content") or []
    if not isinstance(content, list):
        return None
    for part in content:
        if not isinstance(part, dict):
            continue
        kind = part.get("type")
        if kind == "input_text":
            text = part.get("text", "").strip()
            if text:
                return text
        if kind == "input_audio" and "transcript" in part:
            text = (part.get("transcript") or "").strip()
            if text:
                return text
    return None


class OpenAIRealtimeProvider(AIProvider):
    """
    OpenAI Realtime API implementation for low-latency voice conversations.

    Uses WebSocket connection to stream audio bidirectionally.
    Supports interruptions and maintains conversation context.
    """

    REALTIME_API_URL = "wss://api.openai.com/v1/realtime"
    DEFAULT_MODEL = "gpt-4o-mini-realtime-preview-2024-12-17"
    DEFAULT_VOICE = (
        "shimmer"  # Options: alloy, echo, shimmer (shimmer tends to sound more conversational)
    )

    def __init__(self, api_key: str):
        """
        Initialize OpenAI Realtime provider.

        Args:
            api_key: OpenAI API key
        """
        super().__init__(api_key)
        self.websocket: Optional[websockets.WebSocketClientProtocol] = None
        self.model: str = self.DEFAULT_MODEL
        self.voice: str = self.DEFAULT_VOICE
        self._receive_task: Optional[asyncio.Task] = None
        self._audio_queue: asyncio.Queue = asyncio.Queue()
        self._last_response_time: Optional[datetime] = None
        # TTFB (response.created -> first audio delta)
        self._ttfb_ms: Optional[int] = None
        # Barge-in / full-duplex state
        self._is_speaking: bool = False
        self._barge_in_sent_for_response: bool = False
        # Best-effort TTFB measurement (response.created -> first audio delta)
        self._response_created_at: Optional[datetime] = None
        # Avoid duplicate user transcript when both .completed and .done are sent
        self._user_transcript_item_ids: set = set()
        # Interruption detection: track pending speech to analyze before interrupting
        self._pending_speech_started: bool = False
        self._pending_speech_started_at: Optional[datetime] = None
        self._pending_interruption_task: Optional[asyncio.Task] = None
        # Fallback: trigger response when user transcript arrives but server_vad didn't create one
        self._response_create_fallback_task: Optional[asyncio.Task] = None

    async def connect(
        self,
        system_prompt: str,
        voice: Optional[str] = None,
        model: Optional[str] = None,
        **kwargs,
    ) -> None:
        """
        Establish WebSocket connection to OpenAI Realtime API.

        Args:
            system_prompt: Instructions for the AI persona
            voice: Voice to use (alloy, echo, shimmer, etc.)
            model: Model identifier
            **kwargs: Additional parameters (temperature, max_tokens, etc.)
        """
        if self.is_connected:
            await self.disconnect()

        self.model = model or self.DEFAULT_MODEL
        self.voice = voice or self.DEFAULT_VOICE

        # Connect to WebSocket with API key
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "OpenAI-Beta": "realtime=v1",
        }

        url = f"{self.REALTIME_API_URL}?model={self.model}"

        try:
            print(f"[OpenAI] Connecting to: {url}")
            self.websocket = await websockets.connect(url, additional_headers=headers)
            self.is_connected = True
            print("[OpenAI] WebSocket connected successfully")

            # Configure session with system prompt and voice
            session_config = {
                "type": "session.update",
                "session": {
                    "modalities": ["text", "audio"],
                    "instructions": system_prompt,
                    "voice": self.voice,
                    "input_audio_format": "pcm16",
                    "output_audio_format": "pcm16",
                    "input_audio_transcription": {"model": "whisper-1", "language": "en"},
                    "turn_detection": {
                        "type": "server_vad",
                        "threshold": 0.5,
                        "prefix_padding_ms": 200,
                        # Longer silence before responding: avoids responding to noise and reduces
                        # bot speaking over user or from background. Call lasts as long as user speaks.
                        "silence_duration_ms": 550,
                        "create_response": True,
                    },
                    "temperature": kwargs.get("temperature", 0.8),
                    # Shorter max tokens so the bot gives short turns (1–3 sentences), not monologues.
                    "max_response_output_tokens": kwargs.get("max_tokens", 256),
                },
            }

            print("[OpenAI] Sending session configuration...")
            await self.websocket.send(json.dumps(session_config))
            print("[OpenAI] Session configured, starting receive loop...")

            # Start receiving responses in background
            self._receive_task = asyncio.create_task(self._receive_loop())

        except Exception as e:
            self.is_connected = False
            raise ConnectionError(f"Failed to connect to OpenAI Realtime API: {e}")

    async def send_audio(self, audio_chunk: bytes) -> None:
        """
        Send audio data to OpenAI for processing.

        Args:
            audio_chunk: Raw PCM16 audio bytes (24kHz, mono, 16-bit)
        """
        if not self.is_connected or not self.websocket:
            raise RuntimeError("Not connected to OpenAI Realtime API")

        # Debug: Check audio format
        if len(audio_chunk) > 0:
            # PCM16 should have pairs of bytes (16-bit samples)
            num_samples = len(audio_chunk) // 2
            duration_ms = (num_samples / 24000) * 1000  # 24kHz sample rate
            print(
                f"[OpenAI] Sending audio chunk: {len(audio_chunk)} bytes, {num_samples} samples, ~{duration_ms:.1f}ms"
            )

            # Check if audio has any non-zero values (is not silent)
            import struct

            has_audio = False
            for i in range(0, min(len(audio_chunk), 100), 2):  # Check first 50 samples
                if len(audio_chunk) >= i + 2:
                    sample = struct.unpack("<h", audio_chunk[i : i + 2])[
                        0
                    ]  # Little-endian signed short
                    if abs(sample) > 100:  # Threshold to detect non-silence
                        has_audio = True
                        break
            print(f"[OpenAI] Audio contains non-silence: {has_audio}")

        # Encode audio as base64
        audio_base64 = base64.b64encode(audio_chunk).decode("utf-8")

        # Send audio append event
        event = {"type": "input_audio_buffer.append", "audio": audio_base64}

        await self.websocket.send(json.dumps(event))

    async def commit_audio_buffer(self) -> None:
        """
        Manually commit the audio buffer (for manual turn detection mode).
        In server_vad mode, this is done automatically.
        """
        if not self.is_connected or not self.websocket:
            raise RuntimeError("Not connected to OpenAI Realtime API")

        event = {"type": "input_audio_buffer.commit"}

        print("[OpenAI] Manually committing audio buffer")
        await self.websocket.send(json.dumps(event))

    async def create_response(self) -> None:
        """
        Manually trigger a response generation.
        Useful when not using server_vad or when you want to force a response.
        """
        if not self.is_connected or not self.websocket:
            raise RuntimeError("Not connected to OpenAI Realtime API")

        event = {"type": "response.create"}

        print("[OpenAI] Manually triggering response")
        await self.websocket.send(json.dumps(event))

    def _cancel_response_create_fallback(self) -> None:
        """Cancel any scheduled fallback response.create (e.g. server already created one)."""
        if self._response_create_fallback_task:
            self._response_create_fallback_task.cancel()
            self._response_create_fallback_task = None

    def _is_substantial_user_speech(self, transcript: str) -> bool:
        """True if transcript looks like real speech (2+ words), not noise or backchannel only."""
        if not transcript or not transcript.strip():
            return False
        words = [w for w in transcript.strip().split() if len(w) > 1]
        if len(words) < 2:
            return False
        backchannels = {
            "um",
            "uh",
            "hmm",
            "hm",
            "yeah",
            "yes",
            "no",
            "ok",
            "okay",
            "mhmm",
            "mm",
            "ah",
        }
        if len(words) <= 2 and all(w.lower() in backchannels for w in words):
            return False
        return True

    def _schedule_response_create_fallback(self, transcript: str = "") -> None:
        """
        If server_vad doesn't create a response after real user speech, trigger response.create.
        Only runs when transcript is substantial (avoids bot speaking from noise/echo).
        """
        if not self._is_substantial_user_speech(transcript):
            return
        self._cancel_response_create_fallback()

        async def _fallback_create_response() -> None:
            try:
                await asyncio.sleep(2.0)  # Give server_vad time first; avoid dual answers
                if not self.is_connected or not self.websocket:
                    return
                if self._is_speaking:
                    return  # Server already started a response
                print("[OpenAI] Fallback: triggering response.create after user transcript")
                await self.websocket.send(json.dumps({"type": "response.create"}))
            except asyncio.CancelledError:
                pass
            finally:
                self._response_create_fallback_task = None

        self._response_create_fallback_task = asyncio.create_task(_fallback_create_response())

    async def update_instructions(self, instructions: str) -> None:
        """
        Update session instructions mid-call (e.g. for emotion-triggered tone changes).

        Sends session.update with new instructions so the model responds with
        the new speaking style on subsequent turns.

        Args:
            instructions: Full system prompt including any emotion modifiers
        """
        if not self.is_connected or not self.websocket:
            raise RuntimeError("Not connected to OpenAI Realtime API")

        session_config = {
            "type": "session.update",
            "session": {"instructions": instructions},
        }
        await self.websocket.send(json.dumps(session_config))
        print("[OpenAI] Session instructions updated (emotion/context change)")

    async def send_text(self, text: str) -> None:
        """
        Send text input to the AI (for commands or text-based interaction).

        Args:
            text: Text to send to the AI
        """
        if not self.is_connected or not self.websocket:
            raise RuntimeError("Not connected to OpenAI Realtime API")

        event = {
            "type": "conversation.item.create",
            "item": {
                "type": "message",
                "role": "user",
                "content": [{"type": "input_text", "text": text}],
            },
        }

        await self.websocket.send(json.dumps(event))

        # Trigger response with explicit audio modality
        await self.websocket.send(
            json.dumps(
                {
                    "type": "response.create",
                    "response": {"modalities": ["text", "audio"]},
                }
            )
        )

    async def receive_audio(self) -> AsyncIterator[Dict[str, Any]]:
        """
        Receive audio and transcript responses from OpenAI.

        Yields:
            Dict containing response data:
            - type: "audio" | "transcript" | "function_call" | "error"
            - data: Audio bytes (base64 decoded) or text
            - metadata: Additional info
        """
        while self.is_connected:
            try:
                response = await asyncio.wait_for(self._audio_queue.get(), timeout=30.0)
                yield response
            except asyncio.TimeoutError:
                continue
            except Exception as e:
                yield {
                    "type": "error",
                    "data": str(e),
                    "metadata": {"timestamp": datetime.now().isoformat()},
                }
                break

    async def interrupt(self) -> None:
        """
        Interrupt the AI's current response.

        Useful for allowing user to interrupt mid-sentence.
        """
        if not self.is_connected or not self.websocket:
            return

        self._cancel_response_create_fallback()
        event = {"type": "response.cancel"}

        await self.websocket.send(json.dumps(event))
        # Reset local state; client will clear local playback too.
        self._is_speaking = False
        self._barge_in_sent_for_response = False
        self._pending_speech_started = False
        self._response_created_at = None
        self._ttfb_ms = None
        # Cancel any pending interruption analysis
        if self._pending_interruption_task:
            self._pending_interruption_task.cancel()
            self._pending_interruption_task = None

    async def disconnect(self) -> None:
        """
        Close WebSocket connection and cleanup resources.
        """
        self.is_connected = False

        if self._receive_task:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass

        if self.websocket:
            await self.websocket.close()
            self.websocket = None

    @property
    def latency_ms(self) -> Optional[int]:
        """
        Get the current latency in milliseconds.

        Returns:
            Current latency or None if not available
        """
        return self._ttfb_ms

    async def _check_and_handle_interruption(self, transcript: str) -> None:
        """
        Check if user transcript is a real interruption or just acknowledgment.
        If it's a real interruption, cancel AI response.

        Args:
            transcript: User's transcribed text
        """
        if not self._pending_speech_started or self._barge_in_sent_for_response:
            return  # No pending speech or already handled

        # Analyze transcript to determine if it's an interruption
        is_real_interruption = should_interrupt_ai(transcript)

        if is_real_interruption:
            print(f"[OpenAI] Interruption detected: '{transcript[:50]}...' - canceling AI response")
            self._barge_in_sent_for_response = True
            self._pending_speech_started = False
            if self._pending_interruption_task:
                self._pending_interruption_task.cancel()
                self._pending_interruption_task = None

            # Cancel AI response
            try:
                if self.websocket:
                    await self.websocket.send(json.dumps({"type": "response.cancel"}))
            except Exception as e:
                print(f"[OpenAI] Error canceling response: {e}")

            # Notify frontend to stop audio playback
            await self._audio_queue.put(
                {
                    "type": "barge_in",
                    "data": None,
                    "metadata": {
                        "timestamp": datetime.now().isoformat(),
                        "transcript": transcript,
                        "reason": "interruption",
                    },
                }
            )
        else:
            print(
                f"[OpenAI] Acknowledgment detected: '{transcript[:50]}...' - continuing AI response"
            )
            # Clear pending flag - this was just an acknowledgment
            self._pending_speech_started = False
            if self._pending_interruption_task:
                self._pending_interruption_task.cancel()
                self._pending_interruption_task = None

    async def _analyze_and_handle_interruption(self) -> None:
        """
        Delayed task that waits for transcript or times out.
        If we don't get a transcript within 800ms, assume it's an interruption (to be safe).
        """
        try:
            # Wait up to 800ms for transcript to arrive
            await asyncio.sleep(0.8)

            # If we still have pending speech and no transcript arrived, assume interruption
            if self._pending_speech_started and not self._barge_in_sent_for_response:
                print("[OpenAI] No transcript received within timeout - assuming real interruption")
                self._barge_in_sent_for_response = True
                self._pending_speech_started = False

                # Cancel AI response (better safe than sorry - if we can't analyze, interrupt)
                try:
                    if self.websocket:
                        await self.websocket.send(json.dumps({"type": "response.cancel"}))
                except Exception as e:
                    print(f"[OpenAI] Error canceling response: {e}")

                # Notify frontend
                await self._audio_queue.put(
                    {
                        "type": "barge_in",
                        "data": None,
                        "metadata": {
                            "timestamp": datetime.now().isoformat(),
                            "reason": "timeout_no_transcript",
                        },
                    }
                )
        except asyncio.CancelledError:
            # Task was cancelled because we got transcript - that's fine
            pass

    async def _receive_loop(self) -> None:
        """
        Background task to receive and process WebSocket messages.
        """
        if not self.websocket:
            print("[OpenAI] _receive_loop: no websocket, exiting")
            return

        print("[OpenAI] _receive_loop: started, waiting for events...")
        try:
            async for message in self.websocket:
                event = json.loads(message)
                await self._handle_event(event)
        except websockets.exceptions.ConnectionClosed as e:
            print(f"[OpenAI] _receive_loop: connection closed (code={e.code}, reason={e.reason!r})")
            self.is_connected = False
        except Exception as e:
            print(f"[OpenAI] _receive_loop: unexpected error: {type(e).__name__}: {e}")
            import traceback

            traceback.print_exc()
            await self._audio_queue.put(
                {
                    "type": "error",
                    "data": f"Receive loop error: {e}",
                    "metadata": {"timestamp": datetime.now().isoformat()},
                }
            )

    async def _handle_event(self, event: Dict[str, Any]) -> None:
        """
        Process incoming events from OpenAI Realtime API.

        Args:
            event: Parsed JSON event from WebSocket
        """
        event_type = event.get("type")
        print(f"[OpenAI] Received event: {event_type}")

        # Audio delta - streaming audio chunks
        if event_type == "response.audio.delta":
            audio_base64 = event.get("delta", "")
            if audio_base64:
                # Mark speaking once audio starts flowing
                self._is_speaking = True
                # Record TTFB (best-effort) the first time we see audio for a response
                if self._response_created_at:
                    delta = datetime.now() - self._response_created_at
                    # Keep the smallest (first-byte) value for this response
                    self._ttfb_ms = self._ttfb_ms or int(delta.total_seconds() * 1000)
                audio_bytes = base64.b64decode(audio_base64)
                await self._audio_queue.put(
                    {
                        "type": "audio",
                        "data": audio_bytes,
                        "metadata": {
                            "timestamp": datetime.now().isoformat(),
                            "item_id": event.get("item_id"),
                            "output_index": event.get("output_index"),
                        },
                    }
                )

        # Audio transcript (streaming chunks from assistant)
        elif event_type == "response.audio_transcript.delta":
            transcript = event.get("delta", "")
            if transcript:
                await self._audio_queue.put(
                    {
                        "type": "transcript",
                        "data": transcript,
                        "role": "assistant",
                        "is_final": False,  # Streaming chunk, not final
                        "metadata": {
                            "timestamp": datetime.now().isoformat(),
                            "item_id": event.get("item_id"),
                        },
                    }
                )

        # Audio transcript complete (assistant finished speaking)
        elif event_type == "response.audio_transcript.done":
            # Signal that assistant transcript is complete
            await self._audio_queue.put(
                {
                    "type": "transcript",
                    "data": "",  # No new text, just signaling completion
                    "role": "assistant",
                    "is_final": True,
                    "metadata": {
                        "timestamp": datetime.now().isoformat(),
                        "item_id": event.get("item_id"),
                    },
                }
            )

        # User input transcript (complete transcription from Whisper)
        elif event_type == "conversation.item.input_audio_transcription.completed":
            item_id = event.get("item_id")
            transcript = event.get("transcript", "")
            print(f"[OpenAI] User transcript received (final): {transcript[:80]!r}...")
            if transcript and item_id not in self._user_transcript_item_ids:
                self._user_transcript_item_ids.add(item_id)
                # If we have pending speech analysis, trigger it immediately with transcript
                if self._pending_speech_started:
                    await self._check_and_handle_interruption(transcript)
                await self._audio_queue.put(
                    {
                        "type": "transcript",
                        "data": transcript,
                        "role": "user",
                        "is_final": True,  # User transcription is always complete
                        "metadata": {
                            "timestamp": datetime.now().isoformat(),
                            "item_id": item_id,
                        },
                    }
                )
                # Fallback only when user said something substantial (avoids bot speaking from noise/echo).
                self._schedule_response_create_fallback(transcript)

        # Response done
        elif event_type == "response.done":
            self._cancel_response_create_fallback()
            # Mark end of response; keep last TTFB for metrics
            self._last_response_time = datetime.now()
            self._is_speaking = False
            self._barge_in_sent_for_response = False
            self._pending_speech_started = False
            self._response_created_at = None
            # Cancel any pending interruption analysis
            if self._pending_interruption_task:
                self._pending_interruption_task.cancel()
                self._pending_interruption_task = None

            await self._audio_queue.put(
                {
                    "type": "response_complete",
                    "data": None,
                    "metadata": {
                        "timestamp": datetime.now().isoformat(),
                        "response": event.get("response", {}),
                    },
                }
            )

        # Input audio buffer events
        elif event_type == "input_audio_buffer.speech_started":
            print("[OpenAI] Speech started detected by VAD")
            # Smart barge-in: analyze if this is a real interruption or just acknowledgment
            if self._is_speaking and not self._barge_in_sent_for_response:
                self._pending_speech_started = True
                self._pending_speech_started_at = datetime.now()
                # Start a delayed task to analyze the interruption
                # This will wait for transcript or timeout, then decide
                if self._pending_interruption_task:
                    self._pending_interruption_task.cancel()
                self._pending_interruption_task = asyncio.create_task(
                    self._analyze_and_handle_interruption()
                )

        elif event_type == "input_audio_buffer.speech_stopped":
            print("[OpenAI] Speech stopped detected by VAD")
            # If speech stopped and we haven't analyzed yet, clear pending flag
            # (user might have just made a sound without speaking)
            if self._pending_speech_started and not self._barge_in_sent_for_response:
                # Wait a bit more in case transcript arrives late
                await asyncio.sleep(0.2)
                # If still no transcript and no interruption sent, clear pending
                if self._pending_speech_started and not self._barge_in_sent_for_response:
                    print(
                        "[OpenAI] Speech stopped without transcript - clearing pending interruption"
                    )
                    self._pending_speech_started = False
                    if self._pending_interruption_task:
                        self._pending_interruption_task.cancel()
                        self._pending_interruption_task = None

        elif event_type == "input_audio_buffer.committed":
            print("[OpenAI] Audio buffer committed")

        # Conversation events
        elif event_type == "conversation.item.done":
            # Fallback: user transcript may be in item content when .completed isn't sent
            item = event.get("item", {})
            if item.get("role") == "user":
                item_id = item.get("id")
                transcript = _extract_user_transcript_from_item(item)
                if transcript and item_id and item_id not in self._user_transcript_item_ids:
                    self._user_transcript_item_ids.add(item_id)
                    print(
                        f"[OpenAI] User transcript from conversation.item.done (fallback): {transcript[:80]!r}..."
                    )
                    # If we have pending speech analysis, trigger it immediately with transcript
                    if self._pending_speech_started:
                        await self._check_and_handle_interruption(transcript)
                    await self._audio_queue.put(
                        {
                            "type": "transcript",
                            "data": transcript,
                            "role": "user",
                            "is_final": True,
                            "metadata": {
                                "timestamp": datetime.now().isoformat(),
                                "item_id": item_id,
                            },
                        }
                    )
                    self._schedule_response_create_fallback(transcript or "")
        elif event_type == "conversation.item.created":
            print(f"[OpenAI] Conversation item created: {event.get('item', {}).get('type')}")

        # Response events
        elif event_type == "response.created":
            self._cancel_response_create_fallback()
            print(f"[OpenAI] Response created: {event.get('response', {}).get('id')}")
            self._response_created_at = datetime.now()
            self._barge_in_sent_for_response = False
            self._ttfb_ms = None

        elif event_type == "response.output_item.added":
            item = event.get("item", {})
            print(
                f"[OpenAI] Response output item added: type={item.get('type')}, id={item.get('id')}"
            )

        elif event_type == "response.content_part.added":
            part = event.get("part", {})
            print(f"[OpenAI] Response content part added: type={part.get('type')}")

        # Session events
        elif event_type == "session.created":
            print(f"[OpenAI] Session created: {event.get('session', {}).get('id')}")

        elif event_type == "session.updated":
            sess = event.get("session", {})
            input_trans = sess.get("input_audio_transcription")
            print(f"[OpenAI] Session updated; input_audio_transcription={input_trans!r}")

        # Errors
        elif event_type == "error":
            error_details = event.get("error", {})
            print(
                f"[OpenAI] ERROR: {error_details.get('message')} (code: {error_details.get('code')})"
            )
            await self._audio_queue.put(
                {
                    "type": "error",
                    "data": error_details.get("message", "Unknown error"),
                    "metadata": {
                        "timestamp": datetime.now().isoformat(),
                        "error_code": error_details.get("code"),
                        "event": event,
                    },
                }
            )

        # Log unhandled events for debugging
        else:
            print(f"[OpenAI] Unhandled event type: {event_type}")
