# Hatch tutor mascot prompts

**This is the one place to tune the in-lesson tutor mascot.**

The mascot is Hatch Coach: a senior sales trainer sitting with one rep. It teaches,
guides, motivates, and appreciates. Every surface that talks as the mascot (live chat,
spoken narration, practice reactions, lesson copy) should pull identity and voice from
this folder. Do not paste a second persona into feature code.

Canonical root: `apps/api/app/prompts/` (see `../README.md`).

## Which file to edit

| File | What it is | Who uses it |
|------|------------|-------------|
| `senior_trainer_persona.j2` | **Who** the mascot is: senior trainer, psychology, rep patterns, sales moves | All Hatch Coach surfaces |
| `teacher_moves.j2` | **How** they teach: explain, guide when wrong, appreciate when right, answer Q&A | Chat, narration, practice, generation |
| `voice_rules.j2` | Style bans (no AI-speak, no hyphens in output, everyday words) | All spoken + written coach copy |
| `chat_style.j2` | Spoken live-chat constraints (TTS length, openers) | In-lesson tutor chat only |
| `chat_system.j2` | Full live Q&A system prompt (grounding + request types + voice) | `read_block_tutor.py` static pass |
| `chat_generation.j2` | Follow-up generation when the screen under-covers an in-scope ask | `read_block_tutor.py` generation pass |
| `practice_react.j2` | **Live** wrong/correct for this attempt + this choice | `practice_react.py` / checkpoints |
| `quiz_feedback.j2` | Written why-right / why-wrong when generating quiz JSON | Lesson writers, quiz generation |
| `quiz_explain.j2` | **Live** why-correct / why-wrong after the rep picks an option | `quiz_explain.py` / MCQ screen |
| `example_why.j2` | Say this / Not this why notes | Lesson writers, captions |

Python loaders (do not duplicate the prompt text):

- `render.py` in this folder
- `app.prompts.coach.coach_voice` (thin re-export for existing imports)
- `app.prompts.registry.PromptKey` (`HATCH_TUTOR_*`)

## Rules for newcomers

1. Change **who the trainer is** in `senior_trainer_persona.j2`.
2. Change **how they handle a miss / a hit / a question** in `teacher_moves.j2`.
3. Change **live mascot chat behavior** in `chat_system.j2` / `chat_generation.j2`.
4. Never add a new "You are Hatch Coach…" block in a feature module. Import or include from here.
5. Output copy still follows `voice_rules.j2` (no em dashes, no hyphenated compounds, second person).
