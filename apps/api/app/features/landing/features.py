"""AE spoken walkthroughs for landing capabilities.

Keep feature ids in sync with frontend `landingCapabilities.ts`.
Scripts are informative and upbeat — clear help, not a feature dump.
"""

from __future__ import annotations

from typing import TypedDict


class LandingFeatureVoice(TypedDict):
    id: str
    gender: str
    script: str


FEATURES: dict[str, LandingFeatureVoice] = {
    "company-dna": {
        "id": "company-dna",
        "gender": "male",
        "script": (
            "I'm Alex at SalesNest. Here's the simple version of how we help. "
            "It starts with Company Information. "
            "You give us your site, decks, call notes, CRM, objections, and proof. "
            "We turn that into one source of truth for how you actually sell. "
            "Your product. Your buyers. Your talk track. "
            "Every course, every Hatch buyer, every coaching note is built from that DNA. "
            "So enablement matches the business you run, not a generic playbook. "
            "Update DNA once, and the gym updates with you. "
            "Book a demo — I'll load your public site and show you the report card live."
        ),
    },
    "courses-from-dna": {
        "id": "courses-from-dna",
        "gender": "male",
        "script": (
            "Next: courses from your DNA. "
            "Hatch reads Company Information and drafts the path — lessons, quizzes, drills, and roleplays. "
            "You review, publish, and assign. Hours, not a quarter of slide writing. "
            "Same DNA, different path by role. New hire, experienced AE, existing team — "
            "people skip what they know and practice what they sell. "
            "New hires ramp with a real motion before they touch pipeline. "
            "Managers assign by seat and see who finished. "
            "If your team is still hand-building training, book a demo. "
            "I'll generate a module from your site while we're on the call."
        ),
    },
    "practice-and-coach": {
        "id": "practice-and-coach",
        "gender": "male",
        "script": (
            "This is the practice loop — roleplay, score, retry, and coaching in one flow. "
            "Hatch puts reps in a live buyer conversation that sounds like your deals. "
            "They get scored. The weak moment becomes a drill. They retry until it's clean. "
            "After the session, Hatch notes say what worked, what missed, and the next move. "
            "Managers get the drill to assign and the one-on-one to have this week — "
            "so every coach sounds like your best coach. "
            "Company stops burning pipeline as tuition. Reps walk into the real call prepared. "
            "You can try a slice on this page. The full gym uses your DNA. "
            "Book a demo — I'll run a Hatch buyer that sounds like the one you lose sleep over."
        ),
    },
    "readiness-insights": {
        "id": "readiness-insights",
        "gender": "male",
        "script": (
            "Readiness insights answer one question: who is ready, and who needs help. "
            "You see practice quality, score movement, and who's stuck — before it hits forecast. "
            "Skill views show discovery, objections, and closing by person and team, "
            "so you coach the gap that loses deals, not generic workshops. "
            "A leaderboard makes real practice visible — streaks and quality, not vanity minutes. "
            "Reps know the one skill to work next. Managers walk into one-on-ones with receipts. "
            "Leadership walks into a QBR with proof. "
            "Book a demo — we'll open readiness and read it like an operating review."
        ),
    },
    "crm-context": {
        "id": "crm-context",
        "gender": "male",
        "script": (
            "CRM in the loop is how practice stops feeling fake. "
            "You already live in HubSpot or Salesforce — stages, lost reasons, buyer fields. "
            "We connect that so Hatch modules and buyers use the deal you actually run. "
            "Training and CRM tell the same story. "
            "Reps practice the next meeting on their calendar. "
            "Managers coach to stages and lost reasons, not abstract skills. "
            "You don't replace your CRM. You make it teach. "
            "Book a demo — bring a lost reason from last month and I'll show the drill Hatch would build."
        ),
    },
    "see-it-live": {
        "id": "see-it-live",
        "gender": "male",
        "script": (
            "That's the core loop: DNA in, courses out, practice that sticks, readiness you can trust. "
            "There's more when you need it — placement so experienced hires skip what they own, "
            "a library to assign and reuse paths, quizzes before the voice call, "
            "and certifications before anyone touches a live account. "
            "The point isn't a longer feature list. It's one clear gym for your motion. "
            "Book a demo. I'll run it with your site, your role, and a Hatch buyer that sounds like yours."
        ),
    },
}

# Old landing ids → condensed chapters (bookmarks / stale prefetch).
_FEATURE_ALIASES: dict[str, str] = {
    "course-generation": "courses-from-dna",
    "role-personalization": "courses-from-dna",
    "new-hire-onboarding": "courses-from-dna",
    "hatch-roleplay": "practice-and-coach",
    "score-and-retry": "practice-and-coach",
    "hatch-notes": "practice-and-coach",
    "hatch-coaching": "practice-and-coach",
    "readiness-dashboard": "readiness-insights",
    "skill-analytics": "readiness-insights",
    "team-leaderboard": "readiness-insights",
    "many-more": "see-it-live",
}


def get_feature(feature_id: str) -> LandingFeatureVoice | None:
    key = (feature_id or "").strip().lower()
    key = _FEATURE_ALIASES.get(key, key)
    return FEATURES.get(key)
