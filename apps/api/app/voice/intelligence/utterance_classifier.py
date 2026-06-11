"""
Utterance Classifier — Categorises every user transcript before routing.

Classification types:
  BACKCHANNEL, THINKING_FILLER, FAREWELL, REPEAT_REQUEST,
  TOPIC_CHANGE, LOW_CONFIDENCE, NOISE_ONLY, COMPLETION,
  EMOTIONAL_OUTBURST, FULL_UTTERANCE
"""

import re
from dataclasses import dataclass
from enum import Enum
from typing import Optional

import structlog

from app.voice.config import voice_settings

log = structlog.get_logger(__name__)


class ClassificationType(str, Enum):
    BACKCHANNEL = "backchannel"
    THINKING_FILLER = "thinking_filler"
    FAREWELL = "farewell"
    REPEAT_REQUEST = "repeat_request"
    TOPIC_CHANGE = "topic_change"
    LOW_CONFIDENCE = "low_confidence"
    NOISE_ONLY = "noise_only"
    COMPLETION = "completion"
    EMOTIONAL_OUTBURST = "emotional"
    FULL_UTTERANCE = "utterance"


@dataclass
class ClassificationResult:
    type: ClassificationType
    emotion: Optional[str] = None  # for EMOTIONAL_OUTBURST: "frustrated"|"confused"|"excited"
    confidence: float = 1.0


# ── Backchannel vocabulary ────────────────────────────────────────────────────

BACKCHANNELS = {
    "mm",
    "mmm",
    "hmm",
    "mhm",
    "mm-hmm",
    "uh-huh",
    "yeah",
    "yep",
    "yup",
    "ok",
    "okay",
    "right",
    "sure",
    "got it",
    "i see",
    "go on",
    "go ahead",
    "yes",
    "no",
    "oh",
    "ah",
    "aha",
    "huh",
    "really",
    "alright",
    "okay okay",
    "true",
    "exactly",
    "absolutely",
    "totally",
    "definitely",
    "for sure",
    "interesting",
    "makes sense",
    "fair enough",
    "fair point",
    "i know",
    "i know right",
    "of course",
    "naturally",
    "no doubt",
    "understood",
    "got you",
    "gotcha",
    "copy that",
    "roger",
    "tell me more",
    "go ahead",
    "please continue",
    "keep going",
    "good point",
    "true enough",
    "right right",
    "yeah yeah",
    "ok ok",
}

# ── Farewell vocabulary ───────────────────────────────────────────────────────

FAREWELLS = {
    "bye",
    "goodbye",
    "good bye",
    "see you",
    "see ya",
    "see you later",
    "talk later",
    "talk to you later",
    "ttyl",
    "speak later",
    "speak soon",
    "catch you later",
    "catch ya",
    "ciao",
    "adios",
    "au revoir",
    "cya",
    "that's all",
    "that's it",
    "that's everything",
    "all good",
    "we're done",
    "i'm done",
    "i'm all set",
    "all set",
    "i got what i needed",
    "thanks that's all",
    "thanks for your help",
    "thank you goodbye",
    "thanks bye",
    "cheers bye",
    "okay bye",
    "alright bye",
    "gotta go",
    "have to go",
    "need to run",
    "need to go",
    "got to run",
    "i'll let you go",
    "let me go",
    "i'm going to go now",
    "take care",
    "have a good one",
    "have a great day",
    "have a good day",
    "you too",
    "same to you",
    "will do",
    "cheerio",
    "toodles",
    "bye bye",
    "so long",
    "farewell",
    "night",
    "good night",
    "talk soon",
    "later",
    "later gator",
    "peace",
    "peace out",
}

# ── Farewell patterns (partial match) ────────────────────────────────────────

FAREWELL_PATTERNS = [
    r"\bgot(ta| to) go\b",
    r"\bneed(s?) to (run|go|leave)\b",
    r"\btalk (to you )?(later|soon)\b",
    r"\bspeak (to you )?(later|soon)\b",
    r"\bhave a (good|great|nice|wonderful)\b",
    r"\bthanks? (for|goodbye|bye)\b",
    r"\bthat('s| is) (all|it|everything)\b",
]

# ── Repeat request vocabulary ─────────────────────────────────────────────────

REPEAT_REQUESTS = {
    "what",
    "huh",
    "pardon",
    "say again",
    "say that again",
    "what was that",
    "what did you say",
    "could you repeat",
    "can you repeat",
    "repeat that",
    "repeat please",
    "one more time",
    "didn't catch that",
    "didn't get that",
    "didn't hear you",
    "couldn't hear you",
    "come again",
    "i missed that",
}

# ── Thinking fillers ──────────────────────────────────────────────────────────

THINKING_FILLERS = {
    "umm",
    "uhh",
    "let me think",
    "hold on",
    "one second",
    "one moment",
    "give me a second",
    "give me a moment",
    "just a moment",
    "let me see",
    "hmm let me",
    "ok let me think",
    "well let me",
}

# ── Topic change indicators ───────────────────────────────────────────────────

TOPIC_CHANGE_PATTERNS = [
    r"\bactually,?\s+(forget|never mind|scratch that)\b",
    r"\bon (a |the )?different (topic|note|subject)\b",
    r"\bchanging (the )?subject\b",
    r"\bsomething (else|different|other)\b",
    r"\bwait,?\s+actually\b",
    r"\bbut (first|actually|wait)\b",
]

# ── Emotional signals ─────────────────────────────────────────────────────────

ANGER_SIGNALS = [
    "this is ridiculous",
    "that's ridiculous",
    "what the hell",
    "what the heck",
    "are you kidding",
    "are you serious",
    "this is stupid",
    "i'm so frustrated",
    "you're useless",
    "this is useless",
    "i hate this",
    "this doesn't work",
    "i give up",
    "forget it",
    "this is a waste",
    "absolutely not",
    "this is awful",
    "worst",
    "pathetic",
    "terrible service",
    # Extended real-world anger signals
    "what is wrong with you",
    "stop wasting my time",
    "i've had enough",
    "i'm done with this",
    "you people",
    "this is unacceptable",
    "how hard is it",
    "why can't you just",
    "i can't believe this",
    "what a disaster",
    "you're wasting my time",
    "i don't have time for this",
    "enough already",
]

RUDENESS_SIGNALS = [
    "don't lecture me",
    "i already know that",
    "obviously",
    "do you even",
    "give me a break",
    "with all due respect",
    "let me explain something",
    "are you listening",
    "you clearly don't understand",
    "i've worked with better",
    "go away",
    "not interested",
]

IMPATIENCE_SIGNALS = [
    "get to the point",
    "just tell me",
    "how much longer",
    "make it quick",
    "i'm in a rush",
    "just answer the question",
    "bottom line",
    "cut to the chase",
    "i don't have all day",
]

EXCITEMENT_SIGNALS = [
    "that's exactly what i need",
    "this is perfect",
    "let's do it",
    "i'm ready",
    "count me in",
    "when can we start",
    "i'm sold",
    "this solves everything",
    "you had me at",
]

CONFUSION_SIGNALS = [
    "i don't understand",
    "i'm confused",
    "what do you mean",
    "that makes no sense",
    "i'm lost",
    "i don't follow",
    "i didn't get that",
    "what are you talking about",
    "this is confusing",
    "makes no sense",
    "i have no idea",
    "what does that mean",
]

# ── Identity question patterns ────────────────────────────────────────────────

IDENTITY_PATTERNS = [
    r"\bare you (a |an )?(ai|bot|robot|machine|computer|program|chatbot)\b",
    r"\bare you (human|real|a person|alive)\b",
    r"\bam i (talking|speaking) to (a |an )?(ai|bot|robot|human|person|computer)\b",
    r"\bis (this|that) (a |an )?(ai|bot|robot|computer)\b",
]

# ── Pure noise vocabulary ─────────────────────────────────────────────────────

NOISE_SOUNDS = {"ugh", "argh", "eh", "pfft", "tsk", "hmph", "gah"}


class UtteranceClassifier:
    """
    Classifies a transcript into one of the ClassificationTypes.
    No I/O — pure logic.
    """

    def classify(
        self,
        transcript: str,
        confidence: float,
        session,
    ) -> ClassificationResult:
        text = transcript.strip()
        lower = text.lower()
        words = lower.split()
        wc = len(words)
        af = bool(getattr(voice_settings, "STT_ACCENT_FRIENDLY", True))
        hard_cut = 0.30 if af else 0.35

        # 1. Low confidence (hard cutoff — very low quality audio)
        if confidence < hard_cut:
            log.info("turn.classify", type="low_confidence", session_id=session.session_id)
            return ClassificationResult(ClassificationType.LOW_CONFIDENCE, confidence=confidence)

        # 2. Noise only
        if self._is_noise(text, lower, wc, confidence, accent_friendly=af):
            log.info("turn.classify", type="noise_only", session_id=session.session_id)
            return ClassificationResult(ClassificationType.NOISE_ONLY)

        # 3. Farewell
        if self._is_farewell(lower, words, wc):
            log.info("turn.classify", type="farewell", session_id=session.session_id)
            return ClassificationResult(ClassificationType.FAREWELL)

        # 4. Backchannel
        if self._is_backchannel(lower, words, wc, confidence):
            log.info("turn.classify", type="backchannel", session_id=session.session_id)
            return ClassificationResult(ClassificationType.BACKCHANNEL)

        # 5. Thinking filler
        if self._is_thinking_filler(lower, wc):
            log.info("turn.classify", type="thinking_filler", session_id=session.session_id)
            return ClassificationResult(ClassificationType.THINKING_FILLER)

        # 6. Repeat request
        if self._is_repeat_request(lower, wc):
            log.info("turn.classify", type="repeat_request", session_id=session.session_id)
            return ClassificationResult(ClassificationType.REPEAT_REQUEST)

        # 7. Topic change
        if self._is_topic_change(lower):
            log.info("turn.classify", type="topic_change", session_id=session.session_id)
            return ClassificationResult(ClassificationType.TOPIC_CHANGE)

        # 8. Emotional outburst
        emotion = self._detect_emotion(lower)
        if emotion:
            log.info(
                "turn.classify",
                type="emotional",
                emotion=emotion,
                session_id=session.session_id,
            )
            return ClassificationResult(ClassificationType.EMOTIONAL_OUTBURST, emotion=emotion)

        # 9. Low confidence (soft threshold — short AND uncertain, not just short)
        soft_cut, soft_wc = (0.48, 2) if af else (0.55, 3)
        if confidence < soft_cut and wc <= soft_wc:
            return ClassificationResult(ClassificationType.LOW_CONFIDENCE, confidence=confidence)

        log.info("turn.classify", type="utterance", session_id=session.session_id)
        return ClassificationResult(ClassificationType.FULL_UTTERANCE)

    # ── Helpers ────────────────────────────────────────────────────────────────

    def _is_noise(
        self, text: str, lower: str, wc: int, conf: float, *, accent_friendly: bool = False
    ) -> bool:
        # Don't treat known backchannels as noise even if they're short
        if lower.strip() in BACKCHANNELS:
            return False
        # Common call openers — never discard as noise (short + variable STT confidence)
        if lower.strip() in {
            "hello",
            "hi",
            "hey",
            "hi there",
            "hello there",
            "good morning",
            "good afternoon",
        }:
            return False
        if len(text) < 3:
            return True
        # STT hallucinations on room noise often look like 1–2 junk words with low confidence
        short_w, short_c = (0.46, 0.36) if accent_friendly else (0.52, 0.45)
        if wc <= 2 and conf < short_w and len(text.strip()) < 14:
            return True
        if conf < short_c:
            return True
        clean = re.sub(r"[^a-z]", "", lower)
        if not clean:
            return True
        if wc == 1 and lower.strip() in NOISE_SOUNDS:
            return True
        return False

    def _is_farewell(self, lower: str, words: list, wc: int) -> bool:
        if lower in FAREWELLS:
            return True
        for patt in FAREWELL_PATTERNS:
            if re.search(patt, lower):
                return True
        # Partial match on known farewell tokens
        farewell_tokens = {"bye", "goodbye", "ciao", "adios", "farewell", "later"}
        if any(w in farewell_tokens for w in words):
            return True
        return False

    def _is_backchannel(self, lower: str, words: list, wc: int, conf: float) -> bool:
        # Only exact matches from the backchannel vocabulary — never guess from length alone.
        # Short utterances like "Hi there", "Sure, go on", or "How so?" are real turns.
        if lower in BACKCHANNELS:
            return True
        # Allow 2–3 word combinations that are clearly continuers (not greetings/questions)
        if wc <= 3 and lower in BACKCHANNELS:
            return True
        return False

    def _is_thinking_filler(self, lower: str, wc: int) -> bool:
        if lower in THINKING_FILLERS:
            return True
        if wc <= 4:
            for tf in THINKING_FILLERS:
                if lower.startswith(tf):
                    return True
        return False

    def _is_repeat_request(self, lower: str, wc: int) -> bool:
        if lower in REPEAT_REQUESTS:
            return True
        # Only partial match for longer phrases (avoid matching single words like "what" inside full sentences)
        for phrase in REPEAT_REQUESTS:
            if len(phrase) > 5 and phrase in lower:
                return True
        return False

    def _is_topic_change(self, lower: str) -> bool:
        for patt in TOPIC_CHANGE_PATTERNS:
            if re.search(patt, lower):
                return True
        return False

    def _detect_emotion(self, lower: str) -> Optional[str]:
        if any(sig in lower for sig in ANGER_SIGNALS):
            return "frustrated"
        if any(sig in lower for sig in RUDENESS_SIGNALS):
            return "rude"
        if any(sig in lower for sig in IMPATIENCE_SIGNALS):
            return "impatient"
        if any(sig in lower for sig in EXCITEMENT_SIGNALS):
            return "excited"
        if any(sig in lower for sig in CONFUSION_SIGNALS):
            return "confused"
        return None
