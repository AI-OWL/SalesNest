"""
CRM Integration Feature

Provides integrations with external CRM systems:
- HubSpot (OAuth 2.0)
- Salesforce (OAuth 2.0)
- Follow Up Boss (API Key)

Usage:
    from app.features.crm.routes import router as crm_router
    app.include_router(crm_router, prefix="/api/crm", tags=["CRM"])
"""

from .routes import router

__all__ = ["router"]
