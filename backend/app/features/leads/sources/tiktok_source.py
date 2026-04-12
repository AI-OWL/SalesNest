"""TikTok Lead Generation — webhook payload → Lead + structured metadata."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.leads.classification import classify_automotive_field_map
from app.features.leads.persistence import create_ingested_lead

logger = logging.getLogger(__name__)


class TikTokLeadSource:
    TIKTOK_API_BASE = "https://business-api.tiktok.com/open_api/v1.3"

    async def handle_webhook(self, payload: dict[str, Any], org_id: UUID, db: Session) -> list[str]:
        if payload.get("event") != "LEAD":
            return []

        questions = (payload.get("lead_data") or {}).get("questions") or []
        fields = {str(q.get("field_id", "")): str(q.get("value", "")) for q in questions}

        first_name = fields.get("FIRST_NAME", "")
        last_name = fields.get("LAST_NAME", "")
        email = fields.get("EMAIL", "")
        phone = fields.get("PHONE_NUMBER", "")
        zip_code = fields.get("POSTAL_CODE", "")
        state = fields.get("REGION_STATE", "")
        city = fields.get("CITY", "")

        custom_fields = {k: v for k, v in fields.items() if k.startswith("CUSTOM_")}
        classified: dict[str, Any] = {}
        if custom_fields:
            try:
                classified = await classify_automotive_field_map(custom_fields)
            except Exception as e:
                logger.warning("TikTok custom field classification failed: %s", e)

        budget = classified.get("budget")
        budget_num: Optional[float] = None
        if isinstance(budget, (int, float)):
            budget_num = float(budget)
        elif isinstance(budget, str) and budget:
            import re

            nums = re.findall(r"\d+", budget.replace(",", ""))
            if nums:
                budget_num = float(nums[0])

        meta = {
            "ingest_channel": "tiktok",
            "ad_id": payload.get("ad_id", ""),
            "form_id": payload.get("form_id", ""),
            "advertiser_id": payload.get("advertiser_id", ""),
            "event_id": payload.get("event_id", ""),
            "raw_questions": questions,
            "classified_custom_fields": classified,
            "automotive": {
                "vehicle_model": classified.get("vehicle_model") or "",
                "vehicle_make": classified.get("vehicle_make") or "",
                "timeframe": classified.get("timeframe") or "",
                "finance_monthly_budget": budget_num,
                "finance_method": classified.get("finance_method") or "",
                "has_trade_in": classified.get("has_trade_in"),
                "customer_comments": classified.get("comments") or "",
                "zip_code": zip_code,
                "state": state,
                "city": city,
            },
        }

        detail = f"TikTok Lead Ad — Ad ID: {payload.get('ad_id', '')}"[:500]

        lead_id, is_new = create_ingested_lead(
            db,
            org_id=org_id,
            source="tiktok",
            source_detail=detail,
            source_id=str(payload.get("event_id") or payload.get("lead_id") or ""),
            first_name=first_name or "Unknown",
            last_name=last_name or "",
            email=email or None,
            phone=phone or None,
            lead_metadata=meta,
        )
        return [str(lead_id)] if is_new else []
