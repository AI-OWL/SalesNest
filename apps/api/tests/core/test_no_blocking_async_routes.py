"""The API runs one uvicorn worker per VM. Sync DB work inside an ``async def`` route
blocks the event loop, /health stops answering, and the load balancer returns 503
for every request. Sync-Session routes must be plain ``def`` (FastAPI threadpools
them) or hand the sync part to ``run_in_threadpool``.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[2] / "app"

_ROUTE_DECORATORS = {"get", "post", "put", "patch", "delete", "api_route"}
_SYNC_SESSION = re.compile(r"(?<!Async)\bSession\b")
_SYNC_DB_BODY = re.compile(r"\bget_db_session\b|\bSessionLocal\b")
_OFFLOAD_CALLS = {"_run", "run_in_threadpool", "to_thread"}

# Read the raw body (or stream) first, then do short DB work. Keep this list shrinking.
# Also: routes that interleave await LLM with sync DB — wrap DB in run_in_threadpool.
_ALLOWED = {
    "app/features/billing/agent.py:agent_stream",
    "app/features/billing/routes.py:stripe_webhook",
    "app/features/deal_feed/routes.py:upload_media",
    "app/features/pulse/routes.py:news_explain",
    "app/features/support_agent/routes.py:support_chat",
    "app/features/support_agent/routes.py:create_support_ticket",
    # Interleaved LLM + sync DB — offload remaining get_db_session blocks next.
    "app/features/hatch_admin/routes.py:generate_course_modules_from_dna",
    "app/features/hatch_courses/routes.py:generate_content",
    "app/features/hatch_learning/routes.py:capstone_start_voice_session",
    "app/features/hatch_learning/routes.py:hatch_module_assessment_voice_session",
    "app/features/hatch_learning/routes.py:hatch_module_practice_voice_session",
    "app/features/hatch_learning/routes.py:hatch_lesson_practice_voice_session",
    "app/features/hatch_learning/routes.py:hatch_module_assessment_mentor_chat",
    "app/features/hatch_learning/routes.py:hatch_read_block_tutor_chat",
    "app/features/hatch_learning/routes.py:hatch_quiz_explain",
    "app/features/hatch_learning/routes.py:hatch_practice_react",
    "app/features/hatch_learning/routes.py:arena_start",
    "app/features/hatch_learning/routes.py:arena_get_session",
    "app/features/hatch_learning/routes.py:arena_call_complete",
    "app/features/hatch_learning/routes.py:arena_mentor_complete",
    "app/features/hatch_learning/routes.py:arena_mentor_chat",
    "app/features/hatch_placement/routes.py:generate_placement_content",
    "app/features/hatch_placement/routes.py:complete_placement_call",
    "app/features/webhooks/router.py:provider_webhook",
    "app/features/workspace/routes.py:disconnect",
}


def _is_route(fn: ast.AsyncFunctionDef) -> bool:
    for dec in fn.decorator_list:
        if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute):
            if dec.func.attr in _ROUTE_DECORATORS:
                return True
    return False


def _awaited_names(fn: ast.AsyncFunctionDef) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(fn):
        if isinstance(node, ast.Await) and isinstance(node.value, ast.Call):
            func = node.value.func
            if isinstance(func, ast.Name):
                names.add(func.id)
            elif isinstance(func, ast.Attribute):
                names.add(func.attr)
    return names


def _offloads_via_threadpool(tree: ast.Module) -> bool:
    for node in tree.body:
        if isinstance(node, ast.AsyncFunctionDef) and node.name == "_run":
            return "run_in_threadpool" in _awaited_names(node)
    return False


def _uses_sync_db(fn: ast.AsyncFunctionDef) -> bool:
    args = ast.unparse(fn.args)
    body = ast.unparse(fn)
    return bool(_SYNC_SESSION.search(args) or _SYNC_DB_BODY.search(body))


def test_async_routes_do_not_run_sync_db_on_event_loop():
    offenders: list[str] = []
    for path in sorted(APP_ROOT.rglob("*.py")):
        source = path.read_text(encoding="utf-8")
        if "Session" not in source and "get_db_session" not in source:
            continue
        tree = ast.parse(source)
        rel = path.relative_to(APP_ROOT.parent).as_posix()
        run_offloads = _offloads_via_threadpool(tree)
        for node in ast.walk(tree):
            if not isinstance(node, ast.AsyncFunctionDef) or not _is_route(node):
                continue
            if not _uses_sync_db(node):
                continue
            key = f"{rel}:{node.name}"
            if key in _ALLOWED:
                continue
            awaited = _awaited_names(node)
            uses_offload = awaited & _OFFLOAD_CALLS
            if uses_offload and ("_run" not in uses_offload or run_offloads):
                continue
            offenders.append(f"{key} (line {node.lineno})")

    assert not offenders, (
        "async routes with a sync SQLAlchemy Session block the event loop; "
        "make them `def` or offload via run_in_threadpool:\n  " + "\n  ".join(offenders)
    )
