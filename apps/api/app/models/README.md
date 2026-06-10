# Database models

SQLAlchemy table definitions. Logical groupings (per architecture diagram):

| Module | Purpose |
|--------|---------|
| `user.py` | Users, organizations, profiles |
| `token.py` | Encrypted OAuth tokens (CRM + workspace) |
| `alert.py` | Audit logs, rep flags, admin notifications |
| `course.py` | Hatch LMS courses, modules, enrollments, jobs |

Individual table files (e.g. `hatch_modules.py`, `workspace.py`) remain the source of truth; index modules re-export related models for cleaner imports.
