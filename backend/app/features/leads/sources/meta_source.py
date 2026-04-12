"""
Facebook / Instagram Lead Ads — webhook signature (raw body) + Graph API lead fetch.

Store Meta page access tokens under Organization.settings["meta_page_tokens"][page_id].
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
from typing import Any, Optional
from uuid import UUID

import httpx
from sqlalchemy.orm import Session

from app.features.leads.persistence import create_ingested_lead, get_meta_page_access_token

logger = logging.getLogger(__name__)


class MetaLeadSource:
    GRAPH_API_BASE = "https://graph.facebook.com/v19.0"

    def verify_signature(self, raw_body: bytes, signature: str, app_secret: str) -> bool:
        if not signature or not app_secret:
            return False
        expected = "sha256=" + hmac.new(app_secret.encode(), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(signature.strip(), expected.strip())

    def _extract_field(self, field_data: list[dict[str, Any]], *field_names: str) -> str:
        for item in field_data:
            name = str(item.get("name", "")).lower().replace(" ", "_").replace("-", "_")
            values = item.get("values") or []
            for field_name in field_names:
                if field_name.lower() in name and values:
                    return str(values[0])
        return ""

    async def fetch_lead_by_id(
        self,
        leadgen_id: str,
        page_id: str,
        org_id: UUID,
        db: Session,
    ) -> Optional[dict[str, Any]]:
        token = get_meta_page_access_token(db, org_id, page_id)
        if not token:
            logger.warning("No Meta page token for org=%s page=%s", org_id, page_id)
            return None
        url = f"{self.GRAPH_API_BASE}/{leadgen_id}"
        params = {
            "access_token": token,
            "fields": "field_data,created_time,ad_id,form_id",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, params=params)
            if resp.status_code != 200:
                logger.warning(
                    "Meta Graph lead fetch failed: %s %s", resp.status_code, resp.text[:300]
                )
                return None
            return resp.json()

    async def handle_webhook(
        self,
        raw_body: bytes,
        payload: dict[str, Any],
        x_hub_signature_256: str,
        app_secret: str,
        db: Session,
        org_id: UUID,
    ) -> list[str]:
        if app_secret and not self.verify_signature(raw_body, x_hub_signature_256, app_secret):
            raise ValueError("Invalid Meta webhook signature")

        created: list[str] = []
        for entry in payload.get("entry", []) or []:
            for change in entry.get("changes", []) or []:
                if change.get("field") != "leadgen":
                    continue
                value = change.get("value") or {}
                leadgen_id = value.get("leadgen_id")
                page_id = str(value.get("page_id", ""))
                if not leadgen_id or not page_id:
                    continue

                data = await self.fetch_lead_by_id(str(leadgen_id), page_id, org_id, db)
                if not data:
                    continue

                field_data = data.get("field_data") or []
                # Heuristic: Meta payloads do not always label IG vs FB; default facebook.
                platform = "facebook"
                raw_lower = str(payload).lower()
                if "instagram" in raw_lower or str(value.get("ad_name", "")).lower().startswith(
                    "ig"
                ):
                    platform = "instagram"

                ad_context = {
                    "ad_name": value.get("ad_name", ""),
                    "adset_name": value.get("adset_name", ""),
                    "campaign_name": value.get("campaign_name", ""),
                    "ad_id": value.get("ad_id", ""),
                    "platform": platform,
                }

                full_name = self._extract_field(field_data, "full_name", "name")
                first_name = self._extract_field(field_data, "first_name")
                last_name = self._extract_field(field_data, "last_name")
                if full_name and not first_name:
                    parts = full_name.strip().split(" ", 1)
                    first_name = parts[0]
                    last_name = parts[1] if len(parts) > 1 else (last_name or "")

                detail = (
                    f"{platform.title()} Lead Ad — {ad_context.get('campaign_name') or 'Campaign'}"
                )

                budget_str = self._extract_field(
                    field_data,
                    "monthly_budget",
                    "budget",
                    "payment_budget",
                    "max_payment",
                )
                budget_num: Optional[float] = None
                if budget_str:
                    nums = re.findall(r"\d+", budget_str.replace(",", ""))
                    if nums:
                        budget_num = float(nums[0])

                meta_payload = {
                    "ingest_channel": "meta",
                    "ad_context": ad_context,
                    "form_id": data.get("form_id"),
                    "leadgen_id": str(leadgen_id),
                    "page_id": page_id,
                    "created_time": data.get("created_time"),
                    "automotive": {
                        "vehicle_model": self._extract_field(
                            field_data, "vehicle_model", "model_interest", "car_model", "vehicle"
                        ),
                        "vehicle_make": self._extract_field(
                            field_data, "vehicle_make", "make", "brand"
                        ),
                        "zip_code": self._extract_field(
                            field_data, "zip_code", "postal_code", "zip"
                        ),
                        "timeframe": self._extract_field(
                            field_data, "timeframe", "purchase_timeframe", "when_to_buy", "timeline"
                        ),
                        "customer_comments": self._extract_field(
                            field_data, "comments", "message", "notes", "additional_info"
                        ),
                        "finance_method": self._extract_field(
                            field_data,
                            "finance_method",
                            "financing",
                            "payment_type",
                            "purchase_type",
                        ),
                        "finance_monthly_budget": budget_num,
                    },
                    "raw_field_data": field_data,
                }

                lead_id, is_new = create_ingested_lead(
                    db,
                    org_id=org_id,
                    source="instagram" if platform == "instagram" else "facebook",
                    source_detail=detail[:500],
                    source_id=str(leadgen_id),
                    first_name=first_name or "Unknown",
                    last_name=last_name or "",
                    email=self._extract_field(field_data, "email", "email_address") or None,
                    phone=self._extract_field(field_data, "phone_number", "phone", "mobile")
                    or None,
                    lead_metadata=meta_payload,
                )
                if is_new:
                    created.append(str(lead_id))

        return created

    async def register_webhook_subscriptions(self, page_id: str, page_access_token: str) -> bool:
        """Subscribe page to leadgen. Call when dealer connects Meta."""
        url = f"{self.GRAPH_API_BASE}/{page_id}/subscribed_apps"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                params={"access_token": page_access_token, "subscribed_fields": "leadgen"},
            )
            return resp.status_code == 200
