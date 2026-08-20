"""Enterprise governance: tenant isolation, vector namespaces, artifact lineage."""

from app.enterprise.lineage import (
    ARTIFACT_COURSE,
    ARTIFACT_ROLEPLAY_PROMPT,
    ARTIFACT_VIDEO_SCRIPT,
    fingerprint_payload,
    record_generated_artifact,
)
from app.enterprise.tenant import (
    bind_vector_session_to_org,
    org_namespace,
    session_namespace,
    set_current_org_id,
    vector_namespaces_for,
)

__all__ = [
    "ARTIFACT_COURSE",
    "ARTIFACT_ROLEPLAY_PROMPT",
    "ARTIFACT_VIDEO_SCRIPT",
    "bind_vector_session_to_org",
    "fingerprint_payload",
    "org_namespace",
    "record_generated_artifact",
    "session_namespace",
    "set_current_org_id",
    "vector_namespaces_for",
]
