"""Thin Stripe SDK wrapper. All secrets stay on the server."""

from __future__ import annotations

from typing import Any, Optional

from app.core.config import settings

STRIPE_API_VERSION = "2024-12-18.acacia"


class StripeNotConfigured(RuntimeError):
    """Raised when STRIPE_SECRET_KEY is missing."""


def stripe_configured() -> bool:
    return bool((settings.STRIPE_SECRET_KEY or "").strip())


def get_stripe():
    if not stripe_configured():
        raise StripeNotConfigured("Stripe is not configured yet. Set STRIPE_SECRET_KEY.")
    import stripe

    stripe.api_key = settings.STRIPE_SECRET_KEY.strip()
    stripe.api_version = STRIPE_API_VERSION
    return stripe


def construct_event(payload: bytes, signature: str | None) -> Any:
    stripe = get_stripe()
    secret = (settings.STRIPE_WEBHOOK_SECRET or "").strip()
    if not signature:
        raise ValueError("Missing Stripe-Signature header")
    if not secret:
        raise RuntimeError("STRIPE_WEBHOOK_SECRET is not set")
    return stripe.Webhook.construct_event(payload, signature, secret)


def create_customer(*, email: str, name: str, metadata: dict[str, str]) -> Any:
    stripe = get_stripe()
    return stripe.Customer.create(email=email, name=name or None, metadata=metadata)


def create_checkout_session(
    *,
    customer_id: str,
    price_id: str,
    quantity: int,
    success_url: str,
    cancel_url: str,
    metadata: dict[str, str],
    trial_days: int = 0,
) -> Any:
    stripe = get_stripe()
    subscription_data: dict[str, Any] = {"metadata": metadata}
    if trial_days and trial_days > 0:
        subscription_data["trial_period_days"] = int(trial_days)

    return stripe.checkout.Session.create(
        customer=customer_id,
        mode="subscription",
        line_items=[
            {
                "price": price_id,
                "quantity": quantity,
                "adjustable_quantity": {"enabled": True, "minimum": 3, "maximum": 500},
            }
        ],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata,
        subscription_data=subscription_data,
        billing_address_collection="required",
        customer_update={"address": "auto", "name": "auto"},
        allow_promotion_codes=True,
        payment_method_collection="always",
    )


def create_portal_session(*, customer_id: str, return_url: str) -> Any:
    stripe = get_stripe()
    return stripe.billing_portal.Session.create(customer=customer_id, return_url=return_url)


def retrieve_subscription(subscription_id: str) -> Any:
    stripe = get_stripe()
    return stripe.Subscription.retrieve(subscription_id, expand=["items.data.price"])


def retrieve_invoice(invoice_id: str) -> Any:
    stripe = get_stripe()
    return stripe.Invoice.retrieve(invoice_id, expand=["lines.data.price", "customer"])
