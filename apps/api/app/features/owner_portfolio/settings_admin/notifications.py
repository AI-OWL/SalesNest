"""Notifications preferences builders."""

from __future__ import annotations

from typing import Any

from .types import TRIGGER_LABELS, TriggerCategory


def notifications_tab_payload(state: dict[str, Any]) -> dict[str, Any]:
    notif = state.get("notifications") if isinstance(state.get("notifications"), dict) else {}
    triggers_raw = notif.get("triggers") if isinstance(notif.get("triggers"), list) else []
    by_cat = {
        t.get("trigger_category"): t
        for t in triggers_raw
        if isinstance(t, dict) and t.get("trigger_category")
    }

    triggers: list[dict[str, Any]] = []
    for cat in TriggerCategory:
        existing = by_cat.get(cat.value) or {}
        channels = existing.get("channels") if isinstance(existing.get("channels"), dict) else {}
        triggers.append(
            {
                "trigger_category": cat.value,
                "label": TRIGGER_LABELS.get(cat.value, cat.value),
                "enabled": bool(existing.get("enabled", True)),
                "channels": {
                    "email": bool(channels.get("email", True)),
                    "in_app": bool(channels.get("in_app", True)),
                    "sms": bool(channels.get("sms", False)),
                },
                "frequency": existing.get("frequency"),
            }
        )

    global_settings = notif.get("global") if isinstance(notif.get("global"), dict) else {}
    quiet = (
        global_settings.get("quiet_hours")
        if isinstance(global_settings.get("quiet_hours"), dict)
        else {}
    )
    phone = global_settings.get("phone_number")

    return {
        "triggers": triggers,
        "global_settings": {
            "digest_frequency": global_settings.get("digest_frequency") or "weekly",
            "quiet_hours": {
                "start": quiet.get("start") or "21:00",
                "end": quiet.get("end") or "07:00",
                "exempt_high_severity": bool(quiet.get("exempt_high_severity", True)),
            },
            "master_mute_until": global_settings.get("master_mute_until"),
            "phone_number": phone,
            "timezone": global_settings.get("timezone") or "America/New_York",
        },
        "channel_availability": {
            "email": True,
            "in_app": True,
            "sms": bool(phone),
        },
    }
