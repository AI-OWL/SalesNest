"""Google Ads Lead Form Extensions — webhook → Lead."""

from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.leads.classification import classify_automotive_field_map
from app.features.leads.persistence import create_ingested_lead

logger = logging.getLogger(__name__)


class GoogleLeadSource:
    KNOWN = frozenset(
        {
            "full name",
            "name",
            "email",
            "phone number",
            "phone",
            "zip code",
            "zip",
            "postal code",
        }
    )

    async def handle_webhook(self, payload: dict[str, Any], org_id: UUID, db: Session) -> list[str]:
        if payload.get("is_test"):
            return []

        rows = payload.get("user_column_data") or []
        columns = {
            str(item.get("column_name", "")).strip().lower(): str(item.get("string_value", ""))
            for item in rows
        }

        first, last = self._split_name(
            columns.get("full name", "") or columns.get("name", ""),
        )
        email = columns.get("email", "")
        phone = columns.get("phone number", "") or columns.get("phone", "")
        zip_code = (
            columns.get("zip code", "") or columns.get("postal code", "") or columns.get("zip", "")
        )

        unknown_cols = {k: v for k, v in columns.items() if k not in self.KNOWN}
        classified: dict[str, Any] = {}
        if unknown_cols:
            try:
                classified = await classify_automotive_field_map(unknown_cols)
            except Exception as e:
                logger.warning("Google column classification failed: %s", e)

        budget = classified.get("budget")
        budget_num: Optional[float] = None
        if isinstance(budget, (int, float)):
            budget_num = float(budget)
        elif isinstance(budget, str) and budget:
            nums = re.findall(r"\d+", budget.replace(",", ""))
            if nums:
                budget_num = float(nums[0])

        meta = {
            "ingest_channel": "google_ads",
            "lead_id": payload.get("lead_id", ""),
            "campaign_id": payload.get("campaign_id", ""),
            "ad_group_id": payload.get("ad_group_id", ""),
            "creative_id": payload.get("creative_id", ""),
            "gcl_id": payload.get("gcl_id", ""),
            "raw_columns": columns,
            "classified": classified,
            "automotive": {
                "vehicle_model": classified.get("vehicle_model") or "",
                "vehicle_make": classified.get("vehicle_make") or "",
                "timeframe": classified.get("timeframe") or "",
                "finance_monthly_budget": budget_num,
                "zip_code": zip_code,
            },
        }

        lead_id, is_new = create_ingested_lead(
            db,
            org_id=org_id,
            source="google_ads",
            source_detail="Google Ads Lead Form",
            source_id=str(payload.get("lead_id") or ""),
            first_name=first or "Unknown",
            last_name=last or "",
            email=email or None,
            phone=phone or None,
            lead_metadata=meta,
        )
        return [str(lead_id)] if is_new else []

    def _split_name(self, full_name: str) -> tuple[str, str]:
        parts = full_name.strip().split(" ", 1)
        return parts[0], parts[1] if len(parts) > 1 else ""
