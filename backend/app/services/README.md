# `services/`

**Cross-feature** Python services (not HTTP routes).

Examples: company-wide LLM context builders, shared clients used by multiple `features/*` modules.

Prefer placing new code under `features/{name}/` unless two or more features need the same module.
