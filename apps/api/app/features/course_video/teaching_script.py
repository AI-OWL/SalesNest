"""Build a mid-paced sales training VideoScript from theory text.

Senior trainer design (comprehension first):
- Explain why it matters, what it means, how to use it, and what to avoid
- One idea per beat with longer coaching narration
- Role play, contrast, and recap so reps leave ready to say it on a call
- On-screen copy stays clean: no hyphens or dash punctuation
"""

from __future__ import annotations

import re
from typing import Any, Optional

from app.features.course_video.schemas.scenes import VideoScript


def _clean_lines(body: str) -> list[str]:
    lines: list[str] = []
    skip_prefixes = (
        "module context",
        "module:",
        "say this",
        "not this",
        "use this",
        "highlight the",
        "reassure",
    )
    for raw in body.splitlines():
        ln = raw.strip()
        if not ln:
            continue
        ln = re.sub(r"^#+\s*", "", ln)
        ln = re.sub(r"^[-•*]\s*", "", ln)
        ln = re.sub(r"^\d+[.)]\s*", "", ln)
        ln = ln.strip()
        low = ln.lower()
        if any(low.startswith(p) for p in skip_prefixes):
            continue
        if len(ln) < 28:
            continue
        if ln not in lines:
            lines.append(ln)
    expanded: list[str] = []
    for ln in lines:
        parts = re.split(r"(?<=[.!?])\s+", ln)
        if len(parts) >= 2 and len(ln) > 160:
            for p in parts:
                p = p.strip()
                if len(p) >= 28 and p not in expanded:
                    expanded.append(p)
        elif ln not in expanded:
            expanded.append(ln)
    return expanded


def _screen(text: str, n: int) -> str:
    """On-screen copy: clean, readable, no hyphen or dash characters."""
    t = " ".join(str(text or "").split())
    t = t.replace("—", " ").replace("–", " ").replace("‑", " ").replace("-", " ")
    t = t.replace("·", " ").replace("/", " ")
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= n:
        return t
    cut = t[: n - 1].rstrip()
    if " " in cut:
        cut = cut.rsplit(" ", 1)[0]
    return cut


def _clip(text: str, n: int) -> str:
    """Narration helper: keep meaning, allow normal punctuation in speech."""
    t = " ".join(str(text or "").split())
    if len(t) <= n:
        return t
    cut = t[: n - 1].rstrip()
    if " " in cut:
        cut = cut.rsplit(" ", 1)[0]
    return cut


def _coach_point(point: str, idx: int) -> str:
    """Expand a theory line into mid-paced trainer narration."""
    core = _clip(point, 220)
    return (
        f"Teaching point {idx + 1}. Listen carefully. {core} "
        "Here is why this matters on a live call: if you cannot explain it simply, "
        "the buyer will fill the gap with their own story, and that story usually "
        "hurts you. Slow down. Own the idea. Then we will practice how to say it."
    )


def build_full_teaching_script(
    *,
    lesson_title: str,
    module_id: str,
    theory_text: str,
    course_title: Optional[str] = None,
) -> VideoScript:
    """
    Expand theory into a mid-paced training lecture:
    hook → model → deep_dive → application → synthesis.
    Target runtime is typically 4 to 10 minutes depending on content density.
    """
    points = _clean_lines(theory_text)
    top = set(sorted(points, key=lambda p: (-min(len(p), 240), p))[:14])
    points = [p for p in points if p in top][:10]
    if not points:
        points = [
            f"Master the core ideas in {lesson_title}.",
            "Lead with the buyer's world before your pitch.",
            "Tie every claim to a measurable outcome.",
        ]

    hero = points[0]
    second = points[min(1, len(points) - 1)]
    third = points[min(2, len(points) - 1)]
    title_screen = _screen(lesson_title, 90)

    scenes: list[dict[str, Any]] = [
        {
            "id": "scene_01",
            "type": "title",
            "phase": "hook",
            "narration": (
                f"Welcome. Today we train on {lesson_title}. "
                "I am going to coach you the way I would coach a new hire before a real meeting. "
                "We will go at a steady pace. We will define the idea, show why buyers care, "
                "practice the language, and close with a clear self check. "
                "Stay with me. Understanding comes before speed."
            ),
            "duration_hint_seconds": 28,
            "visuals": {
                "kind": "title",
                "headline": title_screen,
                "subhead": "Steady coaching lesson. Watch, understand, then practice.",
                "badge": "Sales training",
            },
        },
        {
            "id": "scene_02",
            "type": "key_stat",
            "phase": "hook",
            "narration": (
                "Here is the standard I want you to hit. "
                "If a manager stopped you in the hallway and asked what this lesson is about, "
                "you should answer in one clear sentence without looking at notes. "
                f"Start from this: {_clip(hero, 180)} "
                "If that feels fuzzy right now, good. That is why we are here."
            ),
            "duration_hint_seconds": 26,
            "visuals": {
                "kind": "key_stat",
                "stat": "1 clear line",
                "label": "Can you explain the value without notes?",
                "context": _screen(hero, 160),
            },
        },
        {
            "id": "scene_03",
            "type": "diagram",
            "phase": "model",
            "narration": (
                "Keep this learning map in your head for the whole lesson. "
                "First, enter the buyer's world. What pressure are they under? "
                "Second, land the teaching point in plain language. "
                "Third, convert it into a line you can say on a call. "
                "If you skip their world and jump to features, you create confusion. "
                "We always move from their world, to the point, to the spoken line."
            ),
            "duration_hint_seconds": 30,
            "visuals": {
                "kind": "diagram",
                "headline": "How we will learn this",
                "nodes": [
                    {"id": "n1", "label": "Buyer world"},
                    {"id": "n2", "label": "Teaching point"},
                    {"id": "n3", "label": "Spoken line"},
                ],
                "edges": [],
            },
        },
        {
            "id": "scene_04",
            "type": "glimpse",
            "phase": "model",
            "narration": (
                "Before we dive deep, name the buyer problem out loud. "
                "Professionals do not open with product. They open with pressure. "
                "Ask yourself: what is expensive, slow, risky, or embarrassing for this buyer "
                "if nothing changes? Hold that pressure. Everything we teach next should "
                "relieve that pressure in a believable way."
            ),
            "duration_hint_seconds": 28,
            "visuals": {
                "kind": "glimpse",
                "headline": "Start in their world",
                "character_name": "You",
                "character_role": "rep",
                "thought": _screen(
                    "What gets worse for the buyer if they do nothing?",
                    140,
                ),
                "action": "Name the pressure before you name the product",
            },
        },
    ]

    scene_i = 5
    deep = points[:7]
    for idx, point in enumerate(deep):
        beat = _screen(point, 96)
        mode = idx % 4
        if mode == 0:
            scenes.append(
                {
                    "id": f"scene_{scene_i:02d}",
                    "type": "glimpse",
                    "phase": "deep_dive",
                    "narration": _coach_point(point, idx),
                    "duration_hint_seconds": 32,
                    "visuals": {
                        "kind": "glimpse",
                        "headline": f"Insight {idx + 1}",
                        "character_name": "You",
                        "character_role": "rep",
                        "thought": _screen(point, 150),
                        "action": "Picture saying this on a live call",
                    },
                }
            )
            scene_i += 1
            # Trainer unpack: common confusion
            scenes.append(
                {
                    "id": f"scene_{scene_i:02d}",
                    "type": "bullets",
                    "phase": "deep_dive",
                    "narration": (
                        f"Let me unpack insight {idx + 1} so there is no confusion. "
                        f"{_clip(point, 160)} "
                        "Do not treat this as a feature list. Treat it as a buyer outcome. "
                        "On the call, lead with the outcome, then support it with one proof point. "
                        "If you list three features too early, the buyer stops listening."
                    ),
                    "duration_hint_seconds": 30,
                    "visuals": {
                        "kind": "bullets",
                        "headline": f"Focus beat {idx + 1}",
                        "bullets": [
                            beat,
                            "Lead with buyer outcome first",
                            "Support with one proof point",
                        ],
                    },
                }
            )
        elif mode == 1:
            scenes.append(
                {
                    "id": f"scene_{scene_i:02d}",
                    "type": "quote",
                    "phase": "deep_dive",
                    "narration": (
                        f"Steal this language for teaching point {idx + 1}. "
                        f"Say it slowly: {_clip(point, 200)} "
                        "Notice the tone. It is confident, specific, and buyer facing. "
                        "Practice it twice. First for accuracy. Second for natural delivery. "
                        "If it sounds like a brochure, rewrite it in your own words but keep the meaning."
                    ),
                    "duration_hint_seconds": 30,
                    "visuals": {
                        "kind": "quote",
                        "quote": _screen(point, 200),
                        "attribution": "Say this",
                    },
                }
            )
        elif mode == 2:
            scenes.append(
                {
                    "id": f"scene_{scene_i:02d}",
                    "type": "role_play",
                    "phase": "deep_dive",
                    "narration": (
                        f"Role play for teaching point {idx + 1}. "
                        "Listen to the rep first. The rep stays in the buyer's world, "
                        f"then lands the point: {_clip(point, 160)} "
                        "Then listen to the buyer response. That response is what you want: curiosity. "
                        "Curiosity means you earned the next question. That is control without pressure."
                    ),
                    "duration_hint_seconds": 34,
                    "visuals": {
                        "kind": "role_play",
                        "setting": "Discovery call",
                        "beat": beat[:80],
                        "left": {
                            "name": "Alex",
                            "role": "rep",
                            "line": _screen(point, 160),
                        },
                        "right": {
                            "name": "Jordan",
                            "role": "buyer",
                            "line": "Interesting. How does that show up for my team?",
                        },
                    },
                }
            )
        else:
            scenes.append(
                {
                    "id": f"scene_{scene_i:02d}",
                    "type": "comparison",
                    "phase": "deep_dive",
                    "narration": (
                        f"Common mistake on teaching point {idx + 1}. "
                        "Weak path: you sound like every other vendor and open with features. "
                        f"Strong path: {_clip(point, 160)} "
                        "Same second on the call. Completely different buyer reaction. "
                        "Choose the strong path every time, even if it feels slower."
                    ),
                    "duration_hint_seconds": 32,
                    "visuals": {
                        "kind": "comparison",
                        "headline": "Weak path versus strong path",
                        "left_label": "Weak",
                        "right_label": "Strong",
                        "left_points": [
                            "We have lots of training content",
                            "Features first",
                            "Sounds generic",
                        ],
                        "right_points": [
                            _screen(point, 90),
                            "Buyer world first",
                            "Clear business outcome",
                        ],
                    },
                }
            )
        scene_i += 1

    # APPLICATION
    strong = _screen(hero, 140)
    scenes.append(
        {
            "id": f"scene_{scene_i:02d}",
            "type": "comparison",
            "phase": "application",
            "narration": (
                "Now put the whole lesson into one decision on the call. "
                "Weak open: we are another training platform with lots of content. "
                "That invites price shopping. "
                f"Strong open: {_clip(hero, 160)} "
                "That invites a business conversation. "
                "Professionals choose the second path even when they feel nervous."
            ),
            "duration_hint_seconds": 34,
            "visuals": {
                "kind": "comparison",
                "headline": "Same moment two paths",
                "left_label": "Weak",
                "right_label": "Strong",
                "left_points": [
                    "We are another training platform with lots of content",
                    "Features first",
                    "Sounds generic",
                ],
                "right_points": [
                    strong,
                    "Buyer world first",
                    "Clear outcome",
                ],
            },
        }
    )
    scene_i += 1
    scenes.append(
        {
            "id": f"scene_{scene_i:02d}",
            "type": "role_play",
            "phase": "application",
            "narration": (
                "Full practice dialogue. Listen once for meaning, then imagine yourself as Alex. "
                f"Alex opens with: {_clip(hero, 150)} "
                "Jordan responds with interest and asks how it shows up for the team. "
                "That is your green light. Next you would ask a discovery question, "
                "not dump five more features. Pause. Breathe. Stay in control."
            ),
            "duration_hint_seconds": 36,
            "visuals": {
                "kind": "role_play",
                "setting": "Live call",
                "beat": _screen(second, 70),
                "left": {
                    "name": "Alex",
                    "role": "rep",
                    "line": strong,
                },
                "right": {
                    "name": "Jordan",
                    "role": "buyer",
                    "line": "That helps. Show me how it lands for my team.",
                },
            },
        }
    )
    scene_i += 1
    scenes.append(
        {
            "id": f"scene_{scene_i:02d}",
            "type": "bullets",
            "phase": "application",
            "narration": (
                "Before we wrap, lock the call sequence. "
                "One: diagnose their world. "
                "Two: land one teaching point clearly. "
                "Three: prove it with a concrete outcome. "
                "Four: ask a question that pulls them forward. "
                "If you reverse that order, you create confusion and objections."
            ),
            "duration_hint_seconds": 30,
            "visuals": {
                "kind": "bullets",
                "headline": "Call sequence to remember",
                "bullets": [
                    "Diagnose their world",
                    "Land one teaching point",
                    "Prove with a clear outcome",
                    "Ask a forward question",
                ],
            },
        }
    )
    scene_i += 1

    takeaways = [_screen(p, 86) for p in (hero, second, third, *points[3:5])]
    takeaways = [t for t in takeaways if t][:4]
    if len(takeaways) < 2:
        takeaways.append("Practice the line out loud")

    scenes.append(
        {
            "id": f"scene_{scene_i:02d}",
            "type": "recap",
            "phase": "synthesis",
            "narration": (
                "Recap at walking pace. These are your memory anchors. "
                + " ".join(f"Number {i + 1}: {t}." for i, t in enumerate(takeaways))
                + " Say them once more in your head before you continue."
            ),
            "duration_hint_seconds": 32,
            "visuals": {
                "kind": "recap",
                "headline": "Walk away cues",
                "takeaways": takeaways[:4],
            },
        }
    )
    scene_i += 1
    scenes.append(
        {
            "id": f"scene_{scene_i:02d}",
            "type": "glimpse",
            "phase": "synthesis",
            "narration": (
                "Final self check. Pause the video if you need to. "
                f"In one sentence, explain: {_clip(hero, 120)} "
                "If you can say it clearly, you are ready for the written notes and the next step. "
                "If not, replay the insight scenes once more. Understanding first. Speed later."
            ),
            "duration_hint_seconds": 28,
            "visuals": {
                "kind": "glimpse",
                "headline": "Your turn",
                "character_name": "You",
                "character_role": "rep",
                "thought": _screen(f"In one line: {_screen(hero, 90)}", 140),
                "action": "Say it out loud before you continue",
            },
        }
    )

    scenes = scenes[:28]
    for sc in scenes:
        vis = sc.get("visuals") or {}
        # Sanitize all string visual fields against hyphens
        if isinstance(vis, dict):
            for key, val in list(vis.items()):
                if isinstance(val, str):
                    vis[key] = _screen(val, max(len(val), 40))
                elif isinstance(val, list):
                    cleaned = []
                    for item in val:
                        if isinstance(item, str):
                            cleaned.append(_screen(item, 120))
                        elif isinstance(item, dict):
                            cleaned.append(
                                {
                                    k: _screen(v, 160) if isinstance(v, str) else v
                                    for k, v in item.items()
                                }
                            )
                        else:
                            cleaned.append(item)
                    vis[key] = cleaned
                elif isinstance(val, dict):
                    vis[key] = {
                        k: _screen(v, 160) if isinstance(v, str) else v for k, v in val.items()
                    }
            if vis.get("kind") == "bullets":
                bullets = list(vis.get("bullets") or [])
                while len(bullets) < 2:
                    bullets.append("Apply on the next call")
                vis["bullets"] = bullets[:6]
            sc["visuals"] = vis

    return VideoScript.model_validate(
        {
            "version": "1",
            "module_id": module_id,
            "module_title": lesson_title,
            "course_title": course_title,
            "brand_accent": "#22D3EE",
            "scenes": scenes,
        }
    )
