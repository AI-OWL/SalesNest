"""AE spoken walkthroughs for landing capabilities. Target ~45 seconds each."""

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
            "I'm Alex at SalesNest. Company DNA is where the whole gym starts. "
            "You give us your site, your decks, your call notes, your CRM, your objections, your proof. "
            "We turn that into one source of truth for how you actually sell. "
            "Not a generic playbook from another industry. Your product. Your ICP. Your competitors. Your talk track. "
            "Every module Hatch generates, every buyer a rep practices against, every coaching note a manager reads "
            "is grounded in that DNA. For the company, enablement finally matches the business you run. "
            "For reps, they stop learning a pitch that is six months out of date. "
            "For managers, you stop rewriting onboarding every time the product changes. "
            "Update DNA once, and the gym updates with you. "
            "Book a demo. I will load your public site live and show you the report card."
        ),
    },
    "course-generation": {
        "id": "course-generation",
        "gender": "male",
        "script": (
            "Course generation is how enablement stops being a writing project. "
            "Most teams spend a quarter building decks that are stale the week they ship. "
            "Hatch reads your Company DNA and drafts a full course. Lessons. Quizzes. Objection drills. Roleplays. "
            "You review it, you publish it, you assign it from the library. Hours, not a quarter. "
            "When the product changes, you regenerate the weak modules instead of starting over. "
            "For the company, you get a living curriculum instead of a graveyard of slides. "
            "For reps, they get a path that sounds like your deals, not a vendor template. "
            "For managers, you assign by role and see who finished, who skipped, and who is ready. "
            "If your team is still hand building training, book a demo. "
            "I will generate a module from your site while we are on the call."
        ),
    },
    "role-personalization": {
        "id": "role-personalization",
        "gender": "male",
        "script": (
            "Role personalization is why a new hire and a five year AE should never get the same path. "
            "Same Company DNA. Different job. Hatch builds a track for the role you assign. "
            "New hire, experienced hire, existing team, even customer success if that is how you sell. "
            "People skip what they already know and spend time on the motion they actually run. "
            "Placement can quiz and voice check them so you are not wasting a closer on week one product basics. "
            "For the company, one DNA feeds every cohort without cloning a dozen programs. "
            "For reps, the work feels like their job, so they finish it. "
            "For managers, you assign a path that matches the seat, then you watch readiness for that seat. "
            "If everyone on your team is still in the same onboarding doc, book a demo. "
            "I will show you two roles, two paths, one source of truth."
        ),
    },
    "new-hire-onboarding": {
        "id": "new-hire-onboarding",
        "gender": "male",
        "script": (
            "New hire onboarding is the tax most sales orgs quietly pay every quarter. "
            "A drive folder. A ride along. Hope. Then you put them on live pipeline and call it training. "
            "SalesNest gives them a path built from your motion. Day one they learn who you sell to. "
            "By week two they are in Hatch calls that sound like your buyers. "
            "By week four they are quota ready, and you can prove it before you assign accounts. "
            "The company stops lighting a quarter on fire. "
            "Reps never walk into a first discovery unprepared. "
            "Managers see readiness instead of waiting for the first lost deal to tell them. "
            "That is how ramp becomes a system, not a personality contest. "
            "Book a demo. I will walk a brand new hire path with your product, not a generic SaaS template."
        ),
    },
    "hatch-roleplay": {
        "id": "hatch-roleplay",
        "gender": "male",
        "script": (
            "Hatch Roleplay is the part that changes the number. "
            "Right now most reps practice on real buyers. That is expensive tuition. "
            "Hatch puts them in a live conversation that sounds like your deals. Your product. Your objections. Your ICP. "
            "They run discovery. They get pushed on price. They ask for the next step. They get scored in the moment. "
            "The company stops burning pipeline on training. "
            "Reps walk into the real call already having heard the hard no. "
            "Managers get a score and a next drill without sitting in on every session. "
            "You can try a slice of this on our landing page with a live buyer. "
            "The full gym uses your DNA so the buyer is not generic. It is yours. "
            "If your team is still learning on live deals, book a demo. "
            "I will run a Hatch buyer that sounds like the one you lose sleep over."
        ),
    },
    "score-and-retry": {
        "id": "score-and-retry",
        "gender": "male",
        "script": (
            "Score and retry is how practice becomes skill instead of theater. "
            "A lot of roleplay tools let someone talk and then shrug. Hatch scores the session. "
            "Clarity. Confidence. Technique. The weak moment becomes a focused drill. "
            "The rep retries until it is clean. Not once. Until the score moves. "
            "For the company, you can see lift, not attendance. "
            "For reps, they know exactly what to fix before the next live call. "
            "For managers, you stop saying try to be more confident and start assigning the drill that fixes the gap. "
            "That is the difference between a gym and a library of recordings nobody rewatches. "
            "Book a demo. I will show a scored session, the weak moment, and the retry path in one screen."
        ),
    },
    "hatch-notes": {
        "id": "hatch-notes",
        "gender": "male",
        "script": (
            "Hatch notes are how a session becomes a better next call, not a three page recap nobody reads. "
            "After every Hatch conversation we tell the rep what worked, what missed, why it mattered, and the next move. "
            "Not generic coaching. Their talk track. Their gap. Their deal type. "
            "The company finally captures what actually happened in practice, so enablement is not folklore. "
            "Reps leave with something they can use tomorrow morning. "
            "Managers spend the one on one on the gap that matters instead of rewatching a Loom. "
            "That is how teams improve in weeks instead of quarters. "
            "If your feedback today is good job or a wall of transcript, book a demo. "
            "I will play you a real session note and you will see why reps actually read these."
        ),
    },
    "hatch-coaching": {
        "id": "hatch-coaching",
        "gender": "male",
        "script": (
            "Hatch coaching is the system behind consistent closers. "
            "Most coaching quality depends on which manager a rep happens to get. That does not scale. "
            "We look at Company DNA, roleplay scores, and the patterns slowing deals down, then we write the plan. "
            "What to coach. What drill to assign. What conversation the manager should have this week. "
            "The company gets a repeatable coaching motion instead of hero managers. "
            "Reps get a personal plan tied to their weak moments, not a team wide pep talk. "
            "Managers stop inventing the one on one from scratch every Monday. "
            "If you want every manager to coach like your best manager, that is the product. "
            "Book a demo. I will show you the plan Hatch would write for a team that looks like yours."
        ),
    },
    "readiness-dashboard": {
        "id": "readiness-dashboard",
        "gender": "male",
        "script": (
            "The readiness dashboard is where enablement becomes a forecast input, not a hope. "
            "You have five tools and still cannot answer a simple question. Who is ready, and who is going to miss. "
            "SalesNest gives you one picture. Practice quality. Score movement. Who is stuck. What to coach this week. "
            "Ramp risk shows up before it shows up in the pipeline. "
            "Reps are not guessing what good looks like. They see the one skill to work next. "
            "Managers walk into one on ones with receipts, not vibes. "
            "Leadership walks into a QBR with proof, not a story. "
            "If your board still asks are they ready and you do not have a clean answer, book a demo. "
            "I will open the readiness view and we will read it like an operating review."
        ),
    },
    "crm-context": {
        "id": "crm-context",
        "gender": "male",
        "script": (
            "CRM context is how practice stops being fake. "
            "You already live in HubSpot or Salesforce. Stages. Lost reasons. Buyer fields. "
            "We connect that so Hatch modules and Hatch buyers use the deal you actually run. "
            "Not a made up persona from a content library. The motion your reps lose on Tuesdays. "
            "For the company, training and CRM finally tell the same story. "
            "For reps, the roleplay sounds like the next meeting on their calendar. "
            "For managers, coaching maps to stages and lost reasons, not abstract skills. "
            "You do not replace your CRM. You make it teach. "
            "Book a demo. Bring a lost reason from last month and I will show you the drill Hatch would build from it."
        ),
    },
    "skill-analytics": {
        "id": "skill-analytics",
        "gender": "male",
        "script": (
            "Skill analytics is how you coach the thing that is actually losing deals. "
            "Most dashboards show completion. We show skill. Discovery quality. Objection handling. Closing control. "
            "By person. By team. By module. So you can see that the floor is fine at rapport and weak at next step. "
            "The company invests enablement where revenue leaks, not where content is easy to assign. "
            "Reps get a map of their game, not a percent complete. "
            "Managers stop running the same workshop for everyone and start targeting the gap. "
            "That is the difference between busy training and training that moves win rate. "
            "Book a demo. I will show a skill view and we will pick the one drill that would change this month's number."
        ),
    },
    "team-leaderboard": {
        "id": "team-leaderboard",
        "gender": "male",
        "script": (
            "The team leaderboard makes practice visible, which is how it becomes culture. "
            "Reps compete on readiness, streaks, and session quality, not who talked the loudest in standup. "
            "Managers see who is putting in the work before forecast risk shows up. "
            "The company gets a clean signal for who is serious about the craft. "
            "It is not a gimmick. People finish what they can see, and they avoid what is hidden. "
            "When the gym is public, the team trains. When it is private, they wait for the live deal. "
            "We keep it about quality, not vanity minutes, so the ranking means they are getting better. "
            "Book a demo. I will show a leaderboard that makes a sales floor want to practice before pipeline is at risk."
        ),
    },
    "many-more": {
        "id": "many-more",
        "gender": "male",
        "script": (
            "And there is more, because a real sales gym is not five buttons. "
            "Placement assessments so experienced hires skip what they already own. "
            "A Hatch library so you assign, publish, and reuse paths instead of losing them in Slack. "
            "Quizzes and checkpoints inside lessons so knowledge sticks before the voice call. "
            "Certifications and readiness gates so nobody touches a live account unprepared. "
            "Integrations with the rest of the stack you already pay for. "
            "The point is not a longer feature list. The point is one loop. "
            "DNA in. Personalized courses out. Roleplay. Notes. Coaching. Proof. "
            "If you want to see the rest on your motion, not a slide, book a demo. "
            "I will run the gym with your site, your role, and a Hatch buyer that sounds like yours."
        ),
    },
}


def get_feature(feature_id: str) -> LandingFeatureVoice | None:
    return FEATURES.get((feature_id or "").strip().lower())
