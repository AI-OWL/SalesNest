"""
UserEmotionDetector — Fine-grained real-time emotion classifier for what the USER says
during a sales training call.

Detects 12 distinct emotional states from transcript text:
  anger | rudeness | impatience | doubt | scepticism | enthusiasm | nervousness
  pressure | condescension | confusion | resignation | excitement

Also exposes:
  - overall_valence: -1.0 to +1.0
  - intensity: 0.0 to 1.0  (how strong the emotion is)
  - is_recovering: bool (was negative, now softening)

This plugs into PersonaEmotionReactor which decides how the AI persona responds
emotionally to the detected user state — realism demands the persona react
in kind (or deliberately counter) to what the user brings to the call.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional


class UserEmotion(str, Enum):
    # Negative emotions — prospect will notice and react to these
    ANGER         = "anger"         # shouting, expletives, name-calling
    RUDENESS      = "rudeness"      # dismissive, condescending to the persona
    IMPATIENCE    = "impatience"    # "get to the point", rushing, cutting off
    DOUBT         = "doubt"         # "I'm not sure", "prove it", sceptical questions
    SCEPTICISM    = "scepticism"    # "that sounds too good", "I've heard this before"
    NERVOUSNESS   = "nervousness"   # filler-heavy, second-guessing, quiet hedging
    PRESSURE      = "pressure"      # urgency tactics, fake scarcity, pushy closing
    CONDESCENSION = "condescension" # "let me explain it simply", "with all due respect"
    RESIGNATION   = "resignation"   # "fine", "whatever", "I'll think about it" (not genuine)
    CONFUSION     = "confusion"     # "I don't follow", "what do you mean", lost

    # Positive emotions — earn prospect trust/warmth in kind
    ENTHUSIASM    = "enthusiasm"    # genuine energy, specific questions, good rapport
    EXCITEMENT    = "excitement"    # "that's exactly what I need", clear buying signals

    NEUTRAL       = "neutral"       # no strong emotional signal this turn (baseline)


# Valence of each emotion (-1 = very negative, +1 = very positive)
EMOTION_VALENCE: dict[UserEmotion, float] = {
    UserEmotion.ANGER:         -1.0,
    UserEmotion.RUDENESS:      -0.9,
    UserEmotion.IMPATIENCE:    -0.6,
    UserEmotion.DOUBT:         -0.4,
    UserEmotion.SCEPTICISM:    -0.5,
    UserEmotion.NERVOUSNESS:   -0.3,
    UserEmotion.PRESSURE:      -0.5,
    UserEmotion.CONDESCENSION: -0.7,
    UserEmotion.RESIGNATION:   -0.6,
    UserEmotion.CONFUSION:     -0.2,
    UserEmotion.ENTHUSIASM:    +0.7,
    UserEmotion.EXCITEMENT:    +0.9,
    UserEmotion.NEUTRAL:       0.0,
}


# ── Signal patterns (regex) ───────────────────────────────────────────────────

_ANGER_PATTERNS = [
    r"\bwhat the (hell|heck|f\*\*\*|damn)\b",
    r"\b(this is|that('s| is)) (ridiculous|absurd|unacceptable|outrageous)\b",
    r"\b(are you|you('re| are)) (kidding|serious|joking)\b",
    r"\b(stop|enough|shut up)\b",
    r"\byou('re| are) (useless|hopeless|pathetic|wasting my time)\b",
    r"\b(this is|you are|that('s| is)) a (joke|waste|disaster)\b",
    r"\bforget (it|this|you|the whole thing)\b",
    r"\bi('m| am) (furious|livid|boiling|raging)\b",
    r"\bwhat is wrong with you\b",
]

_RUDENESS_PATTERNS = [
    r"\b(don't|do not) (tell|lecture|talk to) me\b",
    r"\bi (know|already know) that\b.{0,20}\b(obviously|clearly|duh)\b",
    r"\bdo(n't| not) (waste|insult|patronise|patronize) my\b",
    r"\b(obviously|clearly|duh|of course) (I|we|that|it)\b",
    r"\byou (people|guys|lot) (always|never|just)\b",
    r"\bI('ve| have) (dealt|worked) with better\b",
    r"\bgive me a break\b",
    r"\bgo (away|bother someone else)\b",
]

_IMPATIENCE_PATTERNS = [
    r"\b(get|come) to the point\b",
    r"\bjust (tell|give) me the (price|number|answer|bottom line)\b",
    r"\b(stop|quit) (wasting|beating around|dancing around)\b",
    r"\bhow (much|long|many) (more|longer)\b",
    r"\bi (don't|do not) have (all day|time for this|much time)\b",
    r"\b(quick|quickly|fast|brief(ly)?)\b.{0,20}\b(tell|give|say|explain)\b",
    r"\bmake it (quick|brief|short|snappy)\b",
    r"\bi('m| am) (in a rush|running late|short on time)\b",
    r"\bjust (answer|yes or no|bottom line)\b",
]

_DOUBT_PATTERNS = [
    r"\b(rate lock|apr|dscr|ltv|dti|underwriting|appraisal gap|pmi|escrow)\b",
    r"\b(prove|show|demonstrate|evidence|proof|data|stats|numbers|source)\b",
    r"\bhow do (i|we) (know|verify|confirm|validate|trust)\b",
    r"\b(really|actually|honestly)(\?)?\s*(work(s)?|deliver(s)?|happen(s)?)\b",
    r"\bI('m| am) not (convinced|sure|sold|buying it|seeing it)\b",
    r"\b(that('s| is) hard to|I find it hard to) believe\b",
    r"\bsounds (too good|unlikely|suspicious|off)\b",
    r"\bwhat('s| is) the (catch|fine print|hidden)\b",
    r"\bI need to (see|verify|check|think about)\b",
]

_SCEPTICISM_PATTERNS = [
    r"\b(I've|I have) heard (this|that|it|these) (before|all before|a hundred times)\b",
    r"\beveryone (claims?|says?|promises?)\b",
    r"\bsame (old|thing|pitch|story|spiel)\b",
    r"\bjust (another|one of those|a typical)\b",
    r"\bthat('s| is) what (they all say|everyone says)\b",
    r"\bI('m| am) (sceptical|skeptical|doubtful|wary|cautious)\b",
    r"\bI('ve| have) been (burned|let down|disappointed|misled) before\b",
]

_NERVOUSNESS_PATTERNS = [
    r"\b(I('m| am) worried about|scared (about|that)|freaking out about)\b.{0,25}\b(loan|rate|lock|close|closing)\b",
    r"\b(um|uh|err|ahh)\b.{0,15}\b(I|we|this|that)\b",
    r"\b(I|we) (might|maybe|perhaps|possibly|sort of|kind of)\b.{0,20}\b(consider|think|look)\b",
    r"\bnot (really|entirely|totally|completely) sure\b",
    r"\b(I|we) (don't|do not) want to (commit|decide|rush|jump)\b",
    r"\b(I need|let me) (think|check with|consult|run it by)\b",
    r"\b(maybe|perhaps) (later|another time|some other time)\b",
]

_PRESSURE_PATTERNS = [
    r"\b(only|just) (one|1|a few|two|three) (left|remaining|available)\b",
    r"\b(won't|will not|may not) (last|be available|be here) (long|much longer|forever)\b",
    r"\b(other (buyers?|clients?|people)) are (interested|looking|considering|waiting)\b",
    r"\b(if|unless) you (don't|do not|won't) (act|decide|move) (now|today|fast|quickly)\b",
    r"\b(limited time|limited offer|expires|expiry|deadline|closing)\b",
    r"\b(special|exclusive|one-time) (offer|deal|opportunity|price) (just for you|today only)\b",
    r"\bI('m| am) (calling|reaching out to) (other|multiple) (people|clients)\b",
]

_CONDESCENSION_PATTERNS = [
    r"\blet me (explain|break it down|simplify) (this|it|for you)\b",
    r"\bwith (all due|the greatest) respect\b",
    r"\byou need to understand\b",
    r"\bactually.{0,10}(that's|it's|you're) (wrong|incorrect|not right|mistaken)\b",
    r"\btrust me,? i('ve| have) (done|seen|been|worked)\b",
    r"\byou (clearly|obviously|apparently) (don't|do not) understand\b",
    r"\bI (know|understand) more about (this|that|it) than\b",
]

_RESIGNATION_PATTERNS = [
    r"\b(fine|whatever|okay|alright|sure),?\s*(I|we|it)\b",
    r"\bI('ll| will) (think|get back|follow up|let you know)\b",
    r"\b(I|we) (need|have) to go\b",
    r"\bsend (me|us|over) (the|some) (info|information|details)\b",
    r"\bI('m| am) (not interested|done here|over this)\b",
    r"\bwe('re| are) going in circles\b",
    r"\bI('ve| have) heard enough\b",
]

_CONFUSION_PATTERNS = [
    r"\b(I don't|I do not|we don't) (follow|understand|get it|see it)\b",
    r"\bwhat (do you|does that) mean\b",
    r"\bcan you (clarify|explain|rephrase|simplify)\b",
    r"\b(I|we|it) (makes? no sense|isn't clear|is confusing)\b",
    r"\b(I|we) (lost|confused|not following)\b",
    r"\bsay (that|it) again\b.{0,20}\b(differently|another way|simpler)\b",
]

_ENTHUSIASM_PATTERNS = [
    r"\b(this|that) (is|sounds) (exactly|precisely|just) what (I|we) (need|want|looking for)\b",
    r"\b(tell me|I'd love to know|how does) (more|that work|this work)\b",
    r"\bI('m| am) (really|genuinely|very) (interested|excited|impressed)\b",
    r"\bwhen (can|could) (we|I) (start|begin|get going)\b",
    r"\b(this|that) (addresses|solves|fixes|handles) (my|our|the) (problem|issue|challenge)\b",
    r"\bI('ve| have) been (looking for|waiting for|wanting) (something|this)\b",
]

_EXCITEMENT_PATTERNS = [
    r"\b(this is|that is|you are|I am) (amazing|incredible|fantastic|brilliant|outstanding)\b",
    r"\bwhen (can|could|would) (you|we) (close|finalise|finalize|sign|move forward)\b",
    r"\bI('m| am) (ready|sold|in|on board|convinced)\b",
    r"\blet('s| us) (do it|go|get started|move forward)\b",
    r"\bcount (me|us) in\b",
    r"\b(perfect|exactly right|just what I needed)\b",
]

_ALL_PATTERNS: list[tuple[UserEmotion, list[str]]] = [
    (UserEmotion.ANGER,         _ANGER_PATTERNS),
    (UserEmotion.RUDENESS,      _RUDENESS_PATTERNS),
    (UserEmotion.IMPATIENCE,    _IMPATIENCE_PATTERNS),
    (UserEmotion.DOUBT,         _DOUBT_PATTERNS),
    (UserEmotion.SCEPTICISM,    _SCEPTICISM_PATTERNS),
    (UserEmotion.NERVOUSNESS,   _NERVOUSNESS_PATTERNS),
    (UserEmotion.PRESSURE,      _PRESSURE_PATTERNS),
    (UserEmotion.CONDESCENSION, _CONDESCENSION_PATTERNS),
    (UserEmotion.RESIGNATION,   _RESIGNATION_PATTERNS),
    (UserEmotion.CONFUSION,     _CONFUSION_PATTERNS),
    (UserEmotion.ENTHUSIASM,    _ENTHUSIASM_PATTERNS),
    (UserEmotion.EXCITEMENT,    _EXCITEMENT_PATTERNS),
]

_COMPILED: list[tuple[UserEmotion, list[re.Pattern]]] = [
    (e, [re.compile(p, re.IGNORECASE) for p in patterns])
    for e, patterns in _ALL_PATTERNS
]


@dataclass
class UserEmotionResult:
    primary: UserEmotion
    secondary: Optional[UserEmotion]
    valence: float               # -1.0 to +1.0
    intensity: float             # 0.0 to 1.0 (how many signals fired)
    all_detected: list[UserEmotion]
    is_negative: bool
    is_recovering: bool          # was negative last turn, now positive/neutral
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict:
        return {
            "primary": self.primary.value,
            "secondary": self.secondary.value if self.secondary else None,
            "valence": round(self.valence, 2),
            "intensity": round(self.intensity, 2),
            "all_detected": [e.value for e in self.all_detected],
            "is_negative": self.is_negative,
            "is_recovering": self.is_recovering,
            "timestamp": self.timestamp,
        }


NEUTRAL_RESULT = UserEmotionResult(
    primary=UserEmotion.NEUTRAL,
    secondary=None,
    valence=0.0,
    intensity=0.0,
    all_detected=[],
    is_negative=False,
    is_recovering=False,
)


class UserEmotionDetector:
    """
    Detects nuanced user emotion from transcript text per turn.
    Maintains rolling history for is_recovering detection.
    """

    def __init__(self) -> None:
        self._history: list[UserEmotionResult] = []

    def detect(self, transcript: str) -> UserEmotionResult:
        text = transcript.strip()
        if not text:
            return NEUTRAL_RESULT

        matches: dict[UserEmotion, int] = {}
        for emotion, patterns in _COMPILED:
            for pat in patterns:
                if pat.search(text):
                    matches[emotion] = matches.get(emotion, 0) + 1

        if not matches:
            result = NEUTRAL_RESULT
            self._history.append(result)
            return result

        # Sort by match count then by priority (negatives first for realism)
        ranked = sorted(matches.items(), key=lambda x: -x[1])
        primary = ranked[0][0]
        secondary = ranked[1][0] if len(ranked) > 1 else None
        all_detected = [e for e, _ in ranked]

        total_matches = sum(matches.values())
        max_possible = len(_COMPILED) * 2  # rough upper bound
        intensity = min(1.0, total_matches / max(max_possible * 0.2, 1))

        valence = EMOTION_VALENCE.get(primary, 0.0)
        if secondary:
            valence = valence * 0.7 + EMOTION_VALENCE.get(secondary, 0.0) * 0.3

        is_negative = valence < -0.15

        # Recovering: previous turn was negative, this one is not
        is_recovering = False
        if self._history:
            last = self._history[-1]
            if last.is_negative and not is_negative:
                is_recovering = True

        result = UserEmotionResult(
            primary=primary,
            secondary=secondary,
            valence=valence,
            intensity=intensity,
            all_detected=all_detected,
            is_negative=is_negative,
            is_recovering=is_recovering,
        )
        self._history.append(result)
        if len(self._history) > 10:
            self._history.pop(0)
        return result

    @property
    def last_result(self) -> Optional[UserEmotionResult]:
        return self._history[-1] if self._history else None
