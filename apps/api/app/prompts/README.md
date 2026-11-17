# Centralized LLM instruction repository

**Single place to tune prompts.** All runtime chains resolve files under this directory via `loader.py` and `registry.py`.

**Authoring standard:** see [`PROMPTING_STANDARD.md`](./PROMPTING_STANDARD.md) — Role + Constraint (System-Style), Flavor A/B/C templates, NEVER/ALWAYS hard rules, empty/failure states, and verifiable checklists.

## Architecture

```mermaid
flowchart TB
    subgraph voice [Voice training — both stacks]
        PB[PromptBuilder templates/] --> COMP[compose_training_system_prompt]
        VP[voice/persona/prompt_builder] --> COMP
        COMP --> RL[voice/training_role_lock.j2]
        COMP --> HD[hatch/hatch_curriculum_digest.j2]
        COMP --> LLM[Final system prompt]
    end

    subgraph hatch [Hatch learning]
        ROUTES[routes.py digest] --> CERT[hatch/module_assessment_certification.j2]
        TUTOR[read_block_tutor] --> HT[hatch/tutor/*.j2]
        ARENA[arena_engine] --> AR[hatch/arena/*.j2]
        GEN[ai_content_generator] --> HG[hatch/generation/*.j2]
        LESS[lesson_generator.py] --> HL[hatch/lessons/*.j2]
    end

    subgraph workspace [Workspace watch]
        ORCH[ai-orchestrator nodes] --> WS[workspace/*.j2]
    end

    subgraph other [Other]
        COACH[coach/coach_voice.py] --> HT
        INTEL[intelligence/research.py]
    end
```

## Directory layout

| Path | Purpose | Wired by |
|------|---------|----------|
| `loader.py` | `render_prompt()`, `load_text()` | Everything |
| `registry.py` | `PromptKey` catalog | Docs + path lookup |
| `voice/compose.py` | **Shared voice stack composer** | `compat_router`, `SessionOrchestrator` |
| `voice/training_role_lock.j2` | AI = prospect always | `compose.py` |
| `voice/training_frame.j2` | Training call framing | `voice/persona/prompt_builder.py` |
| `voice/prospect_backstory.j2` | Hatch prospect identity | `voice_persona_bridge.py` |
| `hatch/` | Certification, digest, call personas | `routes.py`, `call_integration.py` |
| `hatch/tutor/` | **Tutor mascot** — senior trainer persona, live chat, voice | `read_block_tutor.py`, `coach/coach_voice.py` |
| `hatch/generation/` | Course/lesson generation | `generation_prompts.py` (re-export) |
| `hatch/arena/` | Arena practice scenarios | `arena_engine.py` |
| `hatch/lessons/` | New-hire module writers | `hatch/*/lesson_generator.py` |
| `templates/` | Realtime voice Jinja tree | `PromptBuilder` → then `compose.py` |
| `workspace/` | Drive chunk + watch graph | `workspace/render.py`, ai-orchestrator |
| `coach/` | Thin loader over `hatch/tutor/` | Existing `COACH_*` imports |
| `intelligence/` | Lead research agents | `ResearchPrompts` (re-export) |

## Voice stacks (unified)

Both paths now call `compose_training_system_prompt()`:

| Engine | Route | Base prompt | + compose layers |
|--------|-------|-------------|------------------|
| Human-parity (default) | `/api/voice/agent/ws/...` | `voice/persona/prompt_builder.py` | role lock, digest, inbound |
| OpenAI Realtime | `/api/training/voice/...` | `PromptBuilder` + `templates/` | same compose layers |

## ai-orchestrator

`apps/ai-orchestrator/prompts/registry.py` resolves templates from **this folder** (`api/app/prompts/workspace/`). No duplicate `.j2` files in ai-orchestrator.

## Not yet migrated

See `INLINE_PROMPT_MODULES` in `registry.py` (deep enrichment, admin analyzers, legacy `prompt_generator.py`, etc.).

## Quick usage

```python
from app.prompts.loader import render_prompt, load_text
from app.prompts.voice.compose import compose_training_system_prompt
from app.prompts.registry import PromptKey, PROMPT_CATALOG
from app.prompts.hatch.tutor.render import tutor_chat_system

digest = render_prompt("hatch/hatch_curriculum_digest.j2", {"digest": "...", "mode": "hatch_module_assessment"})
final = compose_training_system_prompt(base_prompt, session_metadata)

# Live tutor mascot chat — prompts in hatch/tutor/
system = tutor_chat_system()
```
