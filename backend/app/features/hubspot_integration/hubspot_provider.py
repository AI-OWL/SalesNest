import httpx
from typing import Dict, Any
from app.config import settings


class HubSpotProvider:
    """Handles sending data to HubSpot using Private App access token."""

    BASE_URL = "https://api.hubapi.com/crm/v3/objects/contacts"

    def __init__(self):
        self.access_token = settings.HUBSPOT_ACCESS_TOKEN
        if not self.access_token:
            raise ValueError("Missing HUBSPOT_ACCESS_TOKEN in .env")

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json",
        }

    async def create_contact(self, properties: Dict[str, Any]) -> Dict[str, Any]:
        """
        Create a single HubSpot contact.
        """
        payload = {"properties": properties}

        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                self.BASE_URL,
                headers=self._headers(),
                json=payload
            )

        return {
            "status_code": response.status_code,
            "response": response.json()
        }
