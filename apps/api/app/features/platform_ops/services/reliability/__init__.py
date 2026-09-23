from __future__ import annotations

from app.features.platform_ops.services.reliability import repository, service

__all__ = [
    "repository",
    "service",
    "get_overview",
    "get_health_console",
    "get_error_diagnostics",
    "search_traces",
    "get_trace_detail",
    "list_audit_logs",
    "list_feature_flags",
    "toggle_feature_flag",
]

get_overview = service.get_overview
get_health_console = service.get_health_console
get_error_diagnostics = service.get_error_diagnostics
search_traces = service.search_traces
get_trace_detail = service.get_trace_detail
list_audit_logs = service.list_audit_logs
list_feature_flags = service.list_feature_flags
toggle_feature_flag = service.toggle_feature_flag
