# Agent nodes

One file per pipeline step. Wired in [`../graph.py`](../graph.py).

| Node | Role |
|------|------|
| `load_context.py` | Validate context pack |
| `triage.py` | Skip low-signal batches |
| `pattern_miner.py` | Recurring themes |
| `specialists.py` | Mistakes + urgent problems (parallel) |
| `merge.py` | Combine signals |
| `practice_linker.py` | Link themes → weak Hatch drill scores |
| `curriculum.py` | Draft module proposals |
| `quality_check.py` | Drop weak or unsupported proposals |
| `admin_review.py` | HITL interrupt |
| `terminal.py` | skip / persist / discard |

Prompts: [`../../prompts/system.py`](../../prompts/system.py)
