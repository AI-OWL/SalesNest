# ai-orchestrator prompts

Workspace watch graph templates for Flow B:

| Template | Used by |
|----------|---------|
| `workspace/evaluator_critic.j2` | Node 2 — `critic_evaluator` |
| `workspace/course_designer.j2` | Node 4 — `course_generator` |

**All other prompts** (voice training, Hatch certification, tutor mascot, coach debrief) live in the canonical tree:

`apps/api/app/prompts/`

Tutor mascot (senior sales trainer): `apps/api/app/prompts/hatch/tutor/`

Hatch `module_assessment/certification.py` re-exports from `app.prompts.hatch` so developers tune one folder.
