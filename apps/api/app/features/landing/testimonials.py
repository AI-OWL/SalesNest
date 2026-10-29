"""Whitelisted landing testimonials — spoken in first person."""

from __future__ import annotations

from typing import TypedDict


class LandingTestimonial(TypedDict):
    id: str
    gender: str  # male | female
    voice: str
    delivery: str
    script: str


TESTIMONIALS: dict[str, LandingTestimonial] = {
    "michael-chen": {
        "id": "michael-chen",
        "gender": "male",
        "voice": "ash",
        "delivery": (
            "You are Michael Chen, a VP of Sales, telling a peer this over coffee. "
            "American English. Start already inside the story, never by introducing your name or title. "
            "Warm, a little fired up, and proud. Vary your pitch. "
            "Sigh into the opening, then pause. Speed up and smile when the new hire closes. "
            "Drop your voice and slow down on the last sentence, like the number still surprises you. "
            "Use contractions. Sound like a person, not a narrator and not a text-to-speech demo."
        ),
        "script": (
            "We used to light a quarter on fire... just ramping reps. "
            "Then SalesNest started running our real deals. "
            "Week four — a brand-new hire closed a six-figure discovery I would've given to a veteran. "
            "Ramp went from ninety days... to thirty-eight. "
            "Quota stopped being a prayer."
        ),
    },
    "jessica-roberts": {
        "id": "jessica-roberts",
        "gender": "female",
        "voice": "coral",
        "delivery": (
            "You are Jessica Roberts, head of enablement, delighted and a little disbelieving. "
            "American English. Do not introduce yourself. "
            "Start with a small laugh in your voice, like you still can't believe the quote. "
            "Pause before you repeat what the AE said, then say it warmer, almost quoting a friend. "
            "Pick up energy on practice hours. Land the last line sincere, not salesy. "
            "Contractions. Real pitch changes. Never flat, never announcer."
        ),
        "script": (
            "Two weeks in, an AE told me... SalesNest knows our product better than half the sales floor. "
            "Managers stopped guessing who was ready. "
            "Practice hours exploded. "
            "Live-call disasters? They just... stopped. "
            "This is the first training my team actually fights to get more of."
        ),
    },
    "william-carter": {
        "id": "william-carter",
        "gender": "male",
        "voice": "ballad",
        "delivery": (
            "You are William Carter, a CRO who is confident, dry, and a bit amused. "
            "American English. Do not introduce your name or company. "
            "Open low and wry, like you're admitting an old habit. "
            "Punch the word receipts. Let scary accurate land with a short pause and a raised brow. "
            "Get steadier and more serious on the last two sentences. "
            "Contractions. Human pitch. Not a press release."
        ),
        "script": (
            "I used to walk into QBRs with vibes. Now I walk in with receipts. "
            "The coaching notes after every session are... scary accurate. "
            "Win rate moved. The board asked what changed. "
            "We stopped training on Looms — and started training like the deal was already live."
        ),
    },
}
