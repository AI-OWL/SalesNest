"""LiveKit Inference voices for training buyers.

OpenAI TTS only has a handful of voices, so every call sounded the same.
This pool is the published English set LiveKit Inference can speak without a
separate provider key: Deepgram Aura-2, Inworld, and Cartesia Sonic-3.
A session keeps one voice. Later sessions skip voices that just played.
Monotone and childlike voices are left out.
"""

from __future__ import annotations

import hashlib
from collections import deque
from dataclasses import dataclass

_SKIP = {"dominus", "pixie", "julia"}
_RECENT: deque[str] = deque(maxlen=16)
_OWNER: dict[str, str] = {}


@dataclass(frozen=True)
class LiveKitVoice:
    model: str
    voice: str
    gender: str
    label: str

    @property
    def key(self) -> str:
        return f"{self.model}:{self.voice}"


def _aura(name: str, gender: str) -> LiveKitVoice:
    return LiveKitVoice("deepgram/aura-2", name, gender, f"aura-{name}")


def _inworld(name: str, gender: str) -> LiveKitVoice:
    return LiveKitVoice("inworld/inworld-tts-2", name, gender, f"inworld-{name}")


def _cartesia(voice_id: str, gender: str, label: str) -> LiveKitVoice:
    return LiveKitVoice("cartesia/sonic-3", voice_id, gender, label)


_AURA_FEMALE = (
    "amalthea", "andromeda", "asteria", "athena", "aurora", "callista", "cora",
    "cordelia", "delia", "electra", "harmonia", "helena", "hera", "iris", "janus",
    "juno", "luna", "minerva", "ophelia", "pandora", "phoebe", "selene", "thalia",
    "theia", "vesta",
)
_AURA_MALE = (
    "apollo", "arcas", "aries", "atlas", "draco", "hermes", "hyperion", "jupiter",
    "mars", "neptune", "odysseus", "orion", "orpheus", "pluto", "saturn", "zeus",
)
_INWORLD_FEMALE = (
    "Ashley", "Deborah", "Elizabeth", "Hana", "Luna", "Olivia", "Priya", "Sarah",
    "Wendy", "Evelyn", "Celeste", "Pippa", "Tessa", "Abby", "Claire", "Serena",
    "Lauren", "Jessica", "Chloe", "Veronica", "Victoria", "Miranda", "Amina",
    "Kelsey", "Kayla", "Nadia", "Mia", "Naomi", "Bianca", "Eleanor", "Sophie",
    "Anjali", "Saanvi", "Loretta", "Darlene", "Marlene",
)
_INWORLD_MALE = (
    "Alex", "Blake", "Carter", "Clive", "Craig", "Dennis", "Edward", "Hades",
    "Mark", "Ronald", "Shaun", "Theodore", "Timothy", "Hank", "Liam", "Callum",
    "Hamish", "Graham", "Rupert", "Mortimer", "Arjun", "Oliver", "Simon", "Elliot",
    "James", "Gareth", "Vinny", "Ethan", "Tyler", "Jason", "Sebastian", "Victor",
    "Malcolm", "Nate", "Brian", "Derek", "Evan", "Jake", "Grant", "Tristan",
    "Marcus", "Damon", "Cedric", "Jonah", "Levi", "Brandon", "Conrad", "Lucian",
    "Trevor", "Reed", "Duncan", "Felix",
)
_CARTESIA = (
    _cartesia("f786b574-daa5-4673-aa0c-cbe3e8534c02", "female", "cartesia-katie"),
    _cartesia("db6b0ed5-d5d3-463d-ae85-518a07d3c2b4", "female", "cartesia-skylar"),
    _cartesia("62ae83ad-4f6a-430b-af41-a9bede9286ca", "female", "cartesia-gemma"),
    _cartesia("9626c31c-bec5-4cca-baa8-f8ba9e84c8bc", "female", "cartesia-jacqueline"),
    _cartesia("f31cc6a7-c1e8-4764-980c-60a361443dd1", "female", "cartesia-robyn"),
    _cartesia("a5136bf9-224c-4d76-b823-52bd5efcffcc", "male", "cartesia-jameson"),
    _cartesia("ef191366-f52f-447a-a398-ed8c0f2943a1", "male", "cartesia-archie"),
    _cartesia("a167e0f3-df7e-4d52-a9c3-f949145efdab", "male", "cartesia-blake"),
)

VOICES: tuple[LiveKitVoice, ...] = (
    tuple(_aura(name, "female") for name in _AURA_FEMALE)
    + tuple(_aura(name, "male") for name in _AURA_MALE)
    + tuple(_inworld(name, "female") for name in _INWORLD_FEMALE if name.lower() not in _SKIP)
    + tuple(_inworld(name, "male") for name in _INWORLD_MALE if name.lower() not in _SKIP)
    + _CARTESIA
)


def reset_recent_voices() -> None:
    _RECENT.clear()
    _OWNER.clear()


def _remember(choice: LiveKitVoice, session_id: str) -> LiveKitVoice:
    if choice.key not in _RECENT:
        _RECENT.append(choice.key)
    _OWNER[choice.key] = session_id
    return choice


def assign_voice(session_id: str, gender: str) -> LiveKitVoice:
    """One stable voice per session. A different session will not reuse a voice that just played."""
    wanted = (gender or "").strip().lower()
    pool = [item for item in VOICES if wanted not in ("male", "female") or item.gender == wanted]
    if not pool:
        pool = list(VOICES)
    digest = hashlib.sha256(f"{session_id}:{wanted}".encode()).hexdigest()
    start = int(digest[:8], 16) % len(pool)
    hashed = pool[start]
    if hashed.key not in _RECENT or _OWNER.get(hashed.key) == session_id:
        return _remember(hashed, session_id)
    for step in range(1, len(pool)):
        choice = pool[(start + step) % len(pool)]
        if choice.key not in _RECENT:
            return _remember(choice, session_id)
    return _remember(hashed, session_id)
