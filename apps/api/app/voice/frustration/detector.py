"""Rule-based frustration and recovery detection (no LLM)."""

from __future__ import annotations

import re
import time
from typing import Callable, Optional

from app.voice.frustration.models import (
    FRUSTRATION_BANDS,
    RECOVERY_WEIGHTS,
    TRIGGER_WEIGHTS,
    FrustrationEvent,
    FrustrationLevel,
    FrustrationState,
    FrustrationTrigger,
    RecoveryAction,
    RecoveryEvent,
)

GENERIC_PATTERNS = [
    r"\bi (completely|totally|fully) understand\b",
    r"\bgreat (question|point|concern)\b",
    r"\bi hear (you|what you're saying)\b",
    r"\babsolutely\b.{0,20}\bbut\b",
    r"\bI'm confident (we|this|that)\b",
    r"\btrust me\b",
    r"\bI promise\b",
    r"\bthe best (in|on|for)\b",
    r"\bnumber one\b",
    r"\bwhat if I told you\b",
]

ACKNOWLEDGEMENT_PATTERNS = [
    r"\bi (can see|understand) (you're|that you're|why you're) (frustrated|annoyed|upset|concerned|hesitant)",
    r"\bthat('s| is) (fair|a fair|a valid|completely understandable)\b",
    r"\byou('re| are) right\b",
    r"\bi (should have|shouldn't have|apologise|apologize)\b",
    r"\bthat('s| is) (on me|my fault|my mistake)\b",
    r"\bwhat would (make|help)\b.*\b(work|better|right) for you\b",
    r"\bwhat('s| is) (the real|your real|your main|your biggest) concern\b",
    r"\bhow can i (make|fix|address)\b",
]

FALSE_URGENCY_PATTERNS = [
    r"\b(only|just) (one|1|two|2|a few) (left|available|remaining)\b",
    r"\b(won't|will not|may not) (last|be available|be around)\b",
    r"\b(limited time|limited offer|expires|deadline)\b",
    r"\b(other (buyers?|clients?|people) (are|have been) (interested|looking|considering))\b",
    r"\b(if you don't (act|decide|move) (now|today|fast))\b",
]

OVERSELLING_PATTERNS = [
    r"\b(amazing|incredible|fantastic|wonderful|outstanding|exceptional)\b.{0,30}\b(feature|benefit|aspect|part|thing)\b",
    r"\b(perfect(ly)?|ideal(ly)?) (what|for) (you|your)\b",
    r"\bcan't go wrong\b",
    r"\bbest decision\b",
]

SPECIFIC_ANSWER_PATTERNS = [
    r"\b\d{1,3}[,.]?\d{0,3}\s*(percent|%|days|months|years|dollars|\$|k\b)",
    r"\bspecifically\b",
    r"\bfor example\b.{5,}",
    r"\bdata (shows?|suggests?|indicates?)\b",
    r"\bcomps?\b",
    r"\btrack record\b",
    r"\bin the last \d+\b",
]

CLARIFYING_Q_PATTERNS = [
    r"\bwhat('s| is) (the real|your real|your main|your biggest) concern\b",
    r"\bhelp me understand\b",
    r"\bwhat would (make|help)\b.*\b(work|better|right) for you\b",
    r"\bwhat am i missing\b",
]


class FrustrationDetector:
    def __init__(
        self,
        scenario_objections: Optional[list[str]] = None,
        weight_multiplier: Optional[Callable[[FrustrationTrigger, str], float]] = None,
        recoverable: bool = True,
    ) -> None:
        self.scenario_objections = scenario_objections or []
        self._weight_multiplier = weight_multiplier or (lambda _t, _text: 1.0)
        self._recoverable = recoverable
        self._last_persona_turn: str = ""
        self._prev_user_text_for_repeat: str = ""
        self._turn_count: int = 0

    def process_turn(
        self,
        user_text: str,
        persona_previous_turn: str,
        state: FrustrationState,
        turn_index: int,
        *,
        call_elapsed_sec: float = 0.0,
    ) -> FrustrationState:
        self._last_persona_turn = persona_previous_turn
        self._turn_count = turn_index

        triggers = self._detect_triggers(user_text, persona_previous_turn, state)
        for trigger in triggers:
            state = self._apply_trigger(state, trigger, user_text)

        recoveries = self._detect_recoveries(user_text, state)
        if self._recoverable:
            for recovery in recoveries:
                state = self._apply_recovery(state, recovery, user_text)

        now = time.time()
        elapsed = now - state.last_progress_timestamp
        # Long calls imply engagement — do not escalate from "stall" alone after ~4 min.
        if (
            call_elapsed_sec < 240
            and elapsed > 120
            and state.current_level >= FrustrationLevel.IRRITATED
            and (now - state.last_time_waste_event_at) > 45
        ):
            state = self._apply_trigger(state, FrustrationTrigger.TIME_WASTE, user_text)
            state.last_time_waste_event_at = now

        if recoveries:
            state.last_progress_timestamp = now

        if state.current_level > state.peak_level:
            state.peak_level = state.current_level

        self._prev_user_text_for_repeat = user_text.lower()
        return state

    def _detect_triggers(
        self, user_text: str, persona_turn: str, state: FrustrationState
    ) -> list[FrustrationTrigger]:
        found: list[FrustrationTrigger] = []
        text = user_text.lower()

        if any(re.search(p, text) for p in GENERIC_PATTERNS):
            state.consecutive_generic_responses += 1
            if state.consecutive_generic_responses >= 2:
                found.append(FrustrationTrigger.GENERIC_RESPONSE)
        else:
            state.consecutive_generic_responses = max(0, state.consecutive_generic_responses - 1)

        if any(re.search(p, text) for p in FALSE_URGENCY_PATTERNS):
            found.append(FrustrationTrigger.FALSE_URGENCY)

        if state.current_level >= FrustrationLevel.MILDLY_ANNOYED:
            if any(re.search(p, text) for p in OVERSELLING_PATTERNS):
                found.append(FrustrationTrigger.OVERSELLING)

        if self._contains_objection(persona_turn):
            if not self._addresses_objection(user_text, persona_turn):
                state.ignored_objection_count += 1
                if state.ignored_objection_count >= 2:
                    found.append(FrustrationTrigger.IGNORED_OBJECTION)
            else:
                state.ignored_objection_count = max(0, state.ignored_objection_count - 1)

        if self._is_repeated_question(user_text):
            state.repeated_question_count += 1
            found.append(FrustrationTrigger.REPEATED_QUESTION)

        if self._is_price_push(user_text, persona_turn):
            found.append(FrustrationTrigger.PRICE_PUSH)

        condescending = [
            r"\byou (need to|have to|should|must) understand\b",
            r"\blet me (explain|be clear|be honest|be frank) (something|this)\b",
            r"\bactually\b.{0,15}\b(that('s| is) not|you're (wrong|incorrect|mistaken))\b",
            r"\bwith (all due) respect\b",
            r"\btrust me, i('ve| have) (done|seen|been)\b",
        ]
        if any(re.search(p, text) for p in condescending):
            found.append(FrustrationTrigger.CONDESCENDING_TONE)

        if self._looks_like_vague_value_prop(text, persona_turn):
            found.append(FrustrationTrigger.WEAK_VALUE_PROP)

        if self._looks_like_commitment_dodge(text, persona_turn):
            found.append(FrustrationTrigger.COMMITMENT_DODGE)

        return found

    def _detect_recoveries(self, user_text: str, state: FrustrationState) -> list[RecoveryAction]:
        if state.current_level < FrustrationLevel.MILDLY_ANNOYED:
            return []

        found: list[RecoveryAction] = []
        text = user_text.lower()

        if any(re.search(p, text) for p in ACKNOWLEDGEMENT_PATTERNS):
            found.append(RecoveryAction.ACKNOWLEDGED_EMOTION)

        if any(re.search(p, text) for p in CLARIFYING_Q_PATTERNS):
            found.append(RecoveryAction.ASKED_CLARIFYING_Q)

        if any(re.search(p, text) for p in SPECIFIC_ANSWER_PATTERNS):
            found.append(RecoveryAction.GAVE_SPECIFIC_ANSWER)

        mistake_patterns = [
            r"\byou('re| are) right,? i (should|shouldn't|could|couldn't|missed|forgot)\b",
            r"\bi (apologise|apologize|was wrong|made a mistake|should have)\b",
            r"\bfair (point|enough|criticism)\b",
            r"\bthat('s| is) a fair concern and i (dropped|missed|overlooked)\b",
        ]
        if any(re.search(p, text) for p in mistake_patterns):
            found.append(RecoveryAction.ADMITTED_MISTAKE)

        choice_patterns = [
            r"\bwhat (would|works) (best|better) for you\b",
            r"\bwhich (option|approach|way) (would|do) you prefer\b",
            r"\byou can (choose|decide|pick)\b",
            r"\bwhat (matters most|is most important) to you\b",
        ]
        if any(re.search(p, text) for p in choice_patterns):
            found.append(RecoveryAction.OFFERED_CHOICE)

        return found

    def _apply_trigger(
        self, state: FrustrationState, trigger: FrustrationTrigger, user_text: str
    ) -> FrustrationState:
        mult = self._weight_multiplier(trigger, user_text)
        delta = TRIGGER_WEIGHTS[trigger] * mult
        old_level = state.current_level
        state.score = min(100.0, state.score + delta)
        state.current_level = self._score_to_level(state.score)
        state.total_trigger_count += 1

        if state.current_level >= FrustrationLevel.HOSTILE and not state.call_threatened:
            state.call_threatened = True

        event = FrustrationEvent(
            timestamp=time.time(),
            trigger=trigger,
            level_before=old_level,
            level_after=state.current_level,
            user_quote=user_text[:200],
            description=self._trigger_description(trigger, old_level, state.current_level),
        )
        state.events.append(event)
        return state

    def _apply_recovery(
        self, state: FrustrationState, action: RecoveryAction, user_text: str
    ) -> FrustrationState:
        delta = RECOVERY_WEIGHTS[action]
        old_level = state.current_level
        state.score = max(0.0, state.score - delta)
        state.current_level = self._score_to_level(state.score)
        state.total_recovery_count += 1

        if (
            old_level >= FrustrationLevel.FRUSTRATED
            and state.current_level <= FrustrationLevel.IRRITATED
        ):
            state.successfully_de_escalated = True

        recovery = RecoveryEvent(
            timestamp=time.time(),
            action=action,
            level_before=old_level,
            level_after=state.current_level,
            user_quote=user_text[:200],
            description=self._recovery_description(action, old_level, state.current_level),
        )
        state.recoveries.append(recovery)
        return state

    def _score_to_level(self, score: float) -> FrustrationLevel:
        for level, (lo, hi) in FRUSTRATION_BANDS.items():
            if lo <= score <= hi:
                return level
        return FrustrationLevel.DISENGAGED

    def _contains_objection(self, persona_turn: str) -> bool:
        objection_signals = [
            "but",
            "however",
            "i'm not sure",
            "i don't think",
            "what about",
            "my concern",
            "i'm worried",
            "that's too",
            "i need to",
            "i don't like",
            "the problem is",
            "what if",
            "how do i know",
        ]
        return any(sig in persona_turn.lower() for sig in objection_signals)

    def _addresses_objection(self, user_text: str, persona_turn: str) -> bool:
        persona_nouns = [
            w for w in persona_turn.split() if len(w) > 4 and w.replace(".", "").isalpha()
        ]
        ut = user_text.lower()
        return any(noun.lower() in ut for noun in persona_nouns[:8])

    def _is_repeated_question(self, user_text: str) -> bool:
        if not self._prev_user_text_for_repeat:
            return False
        user_words = set(user_text.lower().split())
        prev_words = set(self._prev_user_text_for_repeat.split())
        if len(user_words) < 3 or len(prev_words) < 3:
            return False
        overlap = len(user_words & prev_words) / max(len(user_words), len(prev_words))
        return overlap > 0.65

    def _is_price_push(self, user_text: str, persona_turn: str) -> bool:
        price_push_words = [
            "commission",
            "price",
            "cost",
            "fee",
            "rate",
            "percent",
            "%",
            "money",
            "afford",
        ]
        refusal_words = ["no", "won't", "not", "can't", "too much", "too high", "don't want"]
        user_has_price = any(w in user_text.lower() for w in price_push_words)
        persona_refused = any(w in persona_turn.lower() for w in refusal_words + price_push_words)
        return user_has_price and persona_refused

    def _looks_like_vague_value_prop(self, text: str, persona_turn: str) -> bool:
        if "?" in persona_turn[-40:]:
            return False
        vague = bool(
            re.search(r"\b(great|best|leading|top|world[- ]class|synergy|innovative)\b", text)
        )
        specific = bool(re.search(r"\d", text)) or "for example" in text
        return vague and not specific and len(text.split()) < 22

    def _looks_like_commitment_dodge(self, text: str, persona_turn: str) -> bool:
        if "?" not in persona_turn:
            return False
        q_lower = persona_turn.lower()
        if not any(
            w in q_lower
            for w in (
                "can you",
                "will you",
                "would you",
                "do you",
                "are you",
                "is that",
                "what's your",
            )
        ):
            return False
        dodge = bool(
            re.search(
                r"\b(let me get back|circle back|talk to my|need to check|not sure yet|depends on|we'll see)\b",
                text,
            )
        )
        return dodge

    def _trigger_description(
        self,
        trigger: FrustrationTrigger,
        before: FrustrationLevel,
        after: FrustrationLevel,
    ) -> str:
        _ = before, after
        descriptions = {
            FrustrationTrigger.GENERIC_RESPONSE: "Used a canned response instead of a specific answer",
            FrustrationTrigger.IGNORED_OBJECTION: "Moved past the persona's concern without addressing it",
            FrustrationTrigger.REPEATED_QUESTION: "Asked a question already asked — suggests not listening",
            FrustrationTrigger.PRICE_PUSH: "Pushed price argument after persona declined",
            FrustrationTrigger.FALSE_URGENCY: "Used artificial urgency/scarcity language",
            FrustrationTrigger.OVERSELLING: "Over-enthused features while persona was pulling back",
            FrustrationTrigger.CONDESCENDING_TONE: "Tone came across as patronising or lecturing",
            FrustrationTrigger.INTERRUPTION: "Talked over the persona",
            FrustrationTrigger.TIME_WASTE: "Call stagnated without progress for 90+ seconds",
            FrustrationTrigger.MISSED_BUYING_SIGNAL: "Missed a clear signal of interest from the persona",
            FrustrationTrigger.COMMITMENT_DODGE: "Avoided giving a direct answer when persona asked",
            FrustrationTrigger.WEAK_VALUE_PROP: "Gave a vague benefit without concrete evidence",
        }
        return descriptions.get(trigger, "Frustration trigger detected")

    def _recovery_description(
        self,
        action: RecoveryAction,
        before: FrustrationLevel,
        after: FrustrationLevel,
    ) -> str:
        _ = before, after
        descriptions = {
            RecoveryAction.ACKNOWLEDGED_EMOTION: "Named the persona's frustration — strong empathy move",
            RecoveryAction.ASKED_CLARIFYING_Q: "Asked what the real concern was — shows genuine listening",
            RecoveryAction.GAVE_SPECIFIC_ANSWER: "Gave a specific, data-backed answer — builds credibility",
            RecoveryAction.USED_PERSONA_NAME: "Used persona's name — creates personal connection",
            RecoveryAction.ADMITTED_MISTAKE: "Owned an error gracefully — high-trust signal",
            RecoveryAction.LISTENED_FULLY: "Waited for persona to finish — shows respect",
            RecoveryAction.OFFERED_CHOICE: "Gave persona control with a genuine choice",
        }
        return descriptions.get(action, "De-escalation action detected")
