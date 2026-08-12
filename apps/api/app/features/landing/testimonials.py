"""Whitelisted landing testimonials — spoken in first person."""

from __future__ import annotations

from typing import TypedDict


class LandingTestimonial(TypedDict):
    id: str
    gender: str  # male | female
    script: str


TESTIMONIALS: dict[str, LandingTestimonial] = {
    "michael-chen": {
        "id": "michael-chen",
        "gender": "male",
        "script": (
            "I'm Michael Chen, VP of Sales at Meridian. "
            "We used to light a whole quarter on fire ramping new hires. "
            "Decks. Shadowing. Hope. Then SalesNest started running our actual deals, "
            "our actual objections, our actual buyers. "
            "Week four, a brand new rep closed a six figure discovery I would have given to a veteran. "
            "Ramp dropped from ninety days to thirty eight. "
            "If you are still training people on the job, you are paying tuition to your competitors."
        ),
    },
    "jessica-roberts": {
        "id": "jessica-roberts",
        "gender": "female",
        "script": (
            "Jessica Roberts, Head of Revenue Enablement at CloudDock. "
            "I thought enablement was slides and a prayer. "
            "Two weeks into SalesNest, an AE pulled me aside and said Hatch knows our product "
            "better than half the sales floor. "
            "Managers stopped guessing who was ready. Practice hours exploded. "
            "The live call disasters just stopped. "
            "This is the first training my team fights to get more of. Book the demo. I'm serious."
        ),
    },
    "william-carter": {
        "id": "william-carter",
        "gender": "male",
        "script": (
            "William Carter, CRO at Apex. "
            "I used to walk into QBRs with vibes and a spreadsheet. Now I walk in with receipts. "
            "Hatch notes after every session are scary accurate. "
            "Win rate moved. The board asked what changed. "
            "I told them we stopped training on Loom videos and started training like the deal was already live. "
            "If you care about the number, stop hoping reps get better. Put them in the fight before the fight."
        ),
    },
}
