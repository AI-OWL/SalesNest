from __future__ import annotations

from app.features.platform_ops.services.dashboard import repository, service

__all__ = ["repository", "service", "get_overview", "get_kpi_detail"]

get_overview = service.get_overview
get_kpi_detail = service.get_kpi_detail
