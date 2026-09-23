from __future__ import annotations

from app.features.platform_ops.services.notifications import repository, service

__all__ = ["repository", "service", "list_notifications", "mark_read", "mark_all_read"]

list_notifications = service.list_notifications
mark_read = service.mark_read
mark_all_read = service.mark_all_read
