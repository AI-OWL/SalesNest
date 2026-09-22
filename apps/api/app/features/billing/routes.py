"""
Billing HTTP routes.

  GET  /api/billing/subscription     current plan + invoices (admin or owner)
  POST /api/billing/checkout         Stripe Checkout Session
  POST /api/billing/portal           Stripe customer portal
  GET  /api/billing/invoices/{id}    one SalesNest invoice (HTML included)

Aliases required by the platform spec:

  POST /api/v1/stripe/checkout
  POST /api/v1/stripe/webhook
"""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, require_admin

from . import service, webhook_service
from .errors import record_processing_error
from .schemas import CheckoutRequest, CheckoutResponse, InvoiceOut, PortalResponse, SubscriptionOut
from .stripe_client import construct_event

logger = logging.getLogger(__name__)

router = APIRouter()
v1_router = APIRouter()


@router.get("/subscription", response_model=SubscriptionOut)
def get_subscription(
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return service.get_subscription_snapshot(db, auth)


@router.post("/checkout", response_model=CheckoutResponse)
def create_checkout(
    payload: CheckoutRequest,
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return service.start_checkout(db, auth, payload)


@router.post("/portal", response_model=PortalResponse)
def create_portal(
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return service.start_portal(db, auth)


@router.get("/invoices/{invoice_id}", response_model=InvoiceOut)
def get_invoice(
    invoice_id: UUID,
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return service.get_invoice(db, auth, invoice_id, include_html=True)


@v1_router.post("/stripe/checkout", response_model=CheckoutResponse)
def v1_checkout(
    payload: CheckoutRequest,
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return service.start_checkout(db, auth, payload)


@v1_router.post("/stripe/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """
    Public Stripe endpoint. Signature is verified with STRIPE_WEBHOOK_SECRET.
    Entitlements are updated only after this check passes.
    """
    payload = await request.body()
    signature = request.headers.get("stripe-signature")
    event_id = None
    try:
        event = construct_event(payload, signature)
        event_id = getattr(event, "id", None)
        if not webhook_service.claim_event(
            db, str(event_id), "stripe", webhook_service.payload_hash(payload)
        ):
            return {"received": True, "duplicate": True}
        handled = webhook_service.dispatch_event(db, event)
        db.commit()
        return {"received": True, "type": handled}
    except HTTPException:
        raise
    except Exception as exc:
        name = type(exc).__name__.lower()
        if "signature" in name or isinstance(exc, ValueError):
            logger.warning("stripe_webhook_bad_signature: %s", exc)
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        db.rollback()
        record_processing_error(
            None,
            stage="stripe_webhook",
            exc=exc,
            event_id=str(event_id) if event_id else None,
        )
        logger.exception("stripe_webhook_failed event_id=%s", event_id)
        raise HTTPException(status_code=500, detail="Webhook processing failed") from exc
