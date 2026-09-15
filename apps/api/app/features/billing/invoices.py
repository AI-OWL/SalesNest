"""
Build and email a real SalesNest invoice.

Stripe collects the money. This module writes the customer-facing document:
seller, buyer, period, line items, totals, and payment status — the same
blocks a bookkeeper expects to see.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.billing import BillingAccount, Invoice
from app.models.organizations import Organization
from app.models.profiles import Profile

from .catalog import seller_snapshot

logger = logging.getLogger(__name__)


def _html_escape(value: str) -> str:
    return (
        (value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _cents_to_dollars(cents: int | None) -> str:
    amount = int(cents or 0) / 100
    return f"${amount:,.2f}"


def _fmt_date(value: datetime | None) -> str:
    if value is None:
        return "—"
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.strftime("%b %d, %Y")


def allocate_invoice_number(db: Session, issued_at: datetime | None = None) -> str:
    year = (issued_at or _now()).year
    seq = db.execute(text("SELECT nextval('salesnest_invoice_seq')")).scalar()
    return f"SN-{year}-{int(seq):06d}"


def normalize_line_items(raw: list[dict] | None) -> list[dict]:
    lines: list[dict] = []
    for item in raw or []:
        description = str(item.get("description") or "SalesNest subscription").strip()
        quantity = float(item.get("quantity") or 1)
        unit = int(item.get("unit_amount_cents") or 0)
        amount = int(item.get("amount_cents") or round(quantity * unit))
        kind = str(item.get("kind") or "seat")
        lines.append(
            {
                "description": description,
                "quantity": quantity,
                "unit_amount_cents": unit,
                "amount_cents": amount,
                "kind": kind,
            }
        )
    if not lines:
        lines.append(
            {
                "description": "SalesNest subscription",
                "quantity": 1,
                "unit_amount_cents": 0,
                "amount_cents": 0,
                "kind": "seat",
            }
        )
    return lines


def buyer_snapshot_from_account(
    db: Session,
    account: BillingAccount,
    org: Organization,
    covered_names: list[str] | None = None,
) -> dict:
    email = (account.billed_email or "").strip()
    name = (account.billed_name or "").strip() or org.name
    if not email:
        payer = (
            db.query(Profile)
            .filter(Profile.organization_id == org.id)
            .order_by(Profile.created_at.asc())
            .first()
        )
        if payer:
            email = (payer.email or "").strip()
            if not account.billed_name:
                name = (payer.full_name or "").strip() or name
    address = account.billing_address or {}
    locations = covered_names or []
    return {
        "name": name,
        "legal_name": org.name,
        "email": email,
        "tax_id": account.tax_id or "",
        "address_line1": str(address.get("line1") or ""),
        "address_line2": str(address.get("line2") or ""),
        "city": str(address.get("city") or ""),
        "region": str(address.get("state") or address.get("region") or ""),
        "postal_code": str(address.get("postal_code") or ""),
        "country": str(address.get("country") or "US"),
        "locations": locations,
        "billing_mode": account.billing_mode,
    }


def render_invoice_html(
    *,
    invoice_number: str,
    status: str,
    currency: str,
    seller: dict,
    buyer: dict,
    line_items: list[dict],
    subtotal_cents: int,
    tax_cents: int,
    total_cents: int,
    amount_paid_cents: int,
    amount_due_cents: int,
    issued_at: datetime | None,
    due_at: datetime | None,
    paid_at: datetime | None,
    period_start: datetime | None,
    period_end: datetime | None,
    hosted_invoice_url: str | None,
    notes: str | None,
) -> str:
    """HTML a bookkeeper can read: who billed whom, for what, and whether it is paid."""
    seller_name = _html_escape(str(seller.get("legal_name") or "SalesNest"))
    seller_email = _html_escape(str(seller.get("email") or "billing@salesnest.org"))
    seller_support = _html_escape(str(seller.get("support_email") or "info@salesnest.org"))
    seller_address = _html_escape(str(seller.get("address") or "").strip())
    seller_tax = _html_escape(str(seller.get("tax_id") or "").strip())
    seller_entity = _html_escape(str(seller.get("entity") or seller_name))

    buyer_name = _html_escape(str(buyer.get("name") or buyer.get("legal_name") or "Customer"))
    buyer_legal = _html_escape(str(buyer.get("legal_name") or buyer_name))
    buyer_email = _html_escape(str(buyer.get("email") or ""))
    buyer_tax = _html_escape(str(buyer.get("tax_id") or "").strip())
    buyer_bits = [
        str(buyer.get("address_line1") or "").strip(),
        str(buyer.get("address_line2") or "").strip(),
        ", ".join(
            part
            for part in (
                str(buyer.get("city") or "").strip(),
                str(buyer.get("region") or "").strip(),
                str(buyer.get("postal_code") or "").strip(),
            )
            if part
        ),
        str(buyer.get("country") or "").strip(),
    ]
    buyer_address = _html_escape(", ".join(part for part in buyer_bits if part))
    location_names = [str(x) for x in (buyer.get("locations") or []) if str(x).strip()]
    locations_html = ""
    if location_names:
        locations_html = (
            "<div style='margin-top:8px;font-size:12px;color:#4b5563;'>"
            f"<strong>Locations billed:</strong> {_html_escape(', '.join(location_names))}"
            "</div>"
        )

    rows = []
    for item in normalize_line_items(line_items):
        qty = item["quantity"]
        qty_label = f"{qty:g}" if float(qty).is_integer() else f"{qty:.2f}"
        rows.append(
            "<tr>"
            f"<td style='padding:10px 8px;border-bottom:1px solid #e5e7eb;'>{_html_escape(item['description'])}</td>"
            f"<td style='padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;'>{qty_label}</td>"
            f"<td style='padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;'>{_cents_to_dollars(item['unit_amount_cents'])}</td>"
            f"<td style='padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;'>{_cents_to_dollars(item['amount_cents'])}</td>"
            "</tr>"
        )

    status_upper = (status or "open").upper()
    status_color = "#059669" if status_upper == "PAID" else "#b45309"
    paid_line = ""
    if status_upper == "PAID":
        paid_line = (
            f"<div style='margin-top:4px;font-size:12px;color:#059669;'>Paid {_fmt_date(paid_at)}</div>"
        )

    view_btn = ""
    if hosted_invoice_url:
        view_btn = (
            f"<p style='margin:24px 0 0;'>"
            f"<a href='{_html_escape(hosted_invoice_url)}' "
            "style='display:inline-block;background:#111827;color:#fff;padding:10px 18px;"
            "text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;'>"
            "View payment receipt</a></p>"
        )

    notes_html = ""
    if notes:
        notes_html = (
            f"<p style='margin:20px 0 0;font-size:12px;color:#4b5563;'>{_html_escape(notes)}</p>"
        )

    seller_tax_html = f"<div>Tax ID: {seller_tax}</div>" if seller_tax else ""
    buyer_tax_html = f"<div>Tax ID: {buyer_tax}</div>" if buyer_tax else ""
    seller_address_html = f"<div>{seller_address}</div>" if seller_address else ""
    buyer_address_html = f"<div>{buyer_address}</div>" if buyer_address else ""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Invoice { _html_escape(invoice_number) }</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;color:#111827;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background:#111827;padding:22px 28px;">
              <div style="font-size:18px;font-weight:700;color:#fff;letter-spacing:-0.02em;">{seller_name}</div>
              <div style="font-size:12px;color:#d1d5db;margin-top:4px;">Subscription invoice</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <div style="font-size:13px;color:#6b7280;">Invoice</div>
                    <div style="font-size:22px;font-weight:700;margin-top:2px;">{_html_escape(invoice_number)}</div>
                    <div style="margin-top:8px;display:inline-block;background:{status_color};color:#fff;font-size:11px;font-weight:700;letter-spacing:0.04em;padding:3px 8px;border-radius:999px;">{_html_escape(status_upper)}</div>
                    {paid_line}
                  </td>
                  <td style="text-align:right;font-size:13px;color:#4b5563;vertical-align:top;">
                    <div>Issued {_fmt_date(issued_at)}</div>
                    <div>Due {_fmt_date(due_at)}</div>
                    <div>Currency { _html_escape((currency or 'usd').upper()) }</div>
                  </td>
                </tr>
              </table>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                <tr>
                  <td width="50%" style="vertical-align:top;padding-right:16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;color:#6b7280;text-transform:uppercase;">From</div>
                    <div style="margin-top:8px;font-weight:600;">{seller_entity}</div>
                    {seller_address_html}
                    <div>{seller_email}</div>
                    {seller_tax_html}
                  </td>
                  <td width="50%" style="vertical-align:top;padding-left:16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;color:#6b7280;text-transform:uppercase;">Bill to</div>
                    <div style="margin-top:8px;font-weight:600;">{buyer_legal}</div>
                    <div>{buyer_name}</div>
                    {buyer_address_html}
                    <div>{buyer_email}</div>
                    {buyer_tax_html}
                    {locations_html}
                  </td>
                </tr>
              </table>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;background:#f9fafb;border-radius:8px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;color:#4b5563;">
                    <strong style="color:#111827;">Service period</strong>
                    &nbsp;{_fmt_date(period_start)} – {_fmt_date(period_end)}
                  </td>
                </tr>
              </table>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;border-collapse:collapse;">
                <tr>
                  <th style="text-align:left;padding:8px;border-bottom:2px solid #111827;font-size:12px;">Description</th>
                  <th style="text-align:right;padding:8px;border-bottom:2px solid #111827;font-size:12px;">Qty</th>
                  <th style="text-align:right;padding:8px;border-bottom:2px solid #111827;font-size:12px;">Unit</th>
                  <th style="text-align:right;padding:8px;border-bottom:2px solid #111827;font-size:12px;">Amount</th>
                </tr>
                {''.join(rows)}
              </table>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
                <tr>
                  <td></td>
                  <td width="240">
                    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;">
                      <tr>
                        <td style="padding:4px 0;color:#4b5563;">Subtotal</td>
                        <td style="padding:4px 0;text-align:right;">{_cents_to_dollars(subtotal_cents)}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;color:#4b5563;">Tax</td>
                        <td style="padding:4px 0;text-align:right;">{_cents_to_dollars(tax_cents)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;font-weight:700;border-top:1px solid #e5e7eb;">Total</td>
                        <td style="padding:8px 0;text-align:right;font-weight:700;border-top:1px solid #e5e7eb;">{_cents_to_dollars(total_cents)}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;color:#059669;">Amount paid</td>
                        <td style="padding:4px 0;text-align:right;color:#059669;">{_cents_to_dollars(amount_paid_cents)}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;">Amount due</td>
                        <td style="padding:4px 0;text-align:right;">{_cents_to_dollars(amount_due_cents)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              {notes_html}
              {view_btn}

              <p style="margin:28px 0 0;font-size:12px;color:#6b7280;line-height:1.55;">
                This invoice is issued by {seller_entity} for SalesNest subscription software
                and related usage. Payment is processed by Stripe. Questions:
                <a href="mailto:{seller_email}" style="color:#111827;">{seller_email}</a>
                or support at
                <a href="mailto:{seller_support}" style="color:#111827;">{seller_support}</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def upsert_invoice(
    db: Session,
    *,
    account: BillingAccount,
    org: Organization,
    stripe_invoice_id: str | None,
    status: str,
    currency: str,
    subtotal_cents: int,
    tax_cents: int,
    total_cents: int,
    amount_paid_cents: int,
    amount_due_cents: int,
    period_start: datetime | None,
    period_end: datetime | None,
    issued_at: datetime | None,
    due_at: datetime | None,
    paid_at: datetime | None,
    hosted_invoice_url: str | None,
    invoice_pdf_url: str | None,
    line_items: list[dict],
    buyer: dict,
    notes: str | None,
    stripe_number: str | None = None,
) -> Invoice:
    seller = seller_snapshot()
    lines = normalize_line_items(line_items)
    issued = issued_at or _now()

    existing = None
    if stripe_invoice_id:
        existing = (
            db.query(Invoice)
            .filter(Invoice.stripe_invoice_id == stripe_invoice_id)
            .first()
        )

    if existing:
        invoice = existing
    else:
        invoice = Invoice(
            billing_account_id=account.id,
            organization_id=org.id,
            stripe_invoice_id=stripe_invoice_id,
            invoice_number=stripe_number or allocate_invoice_number(db, issued),
        )
        db.add(invoice)

    invoice.status = status
    invoice.currency = (currency or "usd").lower()
    invoice.subtotal_cents = int(subtotal_cents or 0)
    invoice.tax_cents = int(tax_cents or 0)
    invoice.total_cents = int(total_cents or 0)
    invoice.amount_paid_cents = int(amount_paid_cents or 0)
    invoice.amount_due_cents = int(amount_due_cents or 0)
    invoice.period_start = period_start
    invoice.period_end = period_end
    invoice.issued_at = issued
    invoice.due_at = due_at
    invoice.paid_at = paid_at
    invoice.hosted_invoice_url = hosted_invoice_url
    invoice.invoice_pdf_url = invoice_pdf_url
    invoice.seller_snapshot = seller
    invoice.buyer_snapshot = buyer
    invoice.line_items = lines
    invoice.notes = notes
    db.flush()
    return invoice


def invoice_html(invoice: Invoice) -> str:
    return render_invoice_html(
        invoice_number=invoice.invoice_number,
        status=invoice.status,
        currency=invoice.currency,
        seller=invoice.seller_snapshot or seller_snapshot(),
        buyer=invoice.buyer_snapshot or {},
        line_items=list(invoice.line_items or []),
        subtotal_cents=invoice.subtotal_cents,
        tax_cents=invoice.tax_cents,
        total_cents=invoice.total_cents,
        amount_paid_cents=invoice.amount_paid_cents,
        amount_due_cents=invoice.amount_due_cents,
        issued_at=invoice.issued_at,
        due_at=invoice.due_at,
        paid_at=invoice.paid_at,
        period_start=invoice.period_start,
        period_end=invoice.period_end,
        hosted_invoice_url=invoice.hosted_invoice_url,
        notes=invoice.notes,
    )


def send_invoice_email(invoice: Invoice) -> bool:
    """Email the SalesNest invoice to the billed contact. Logs only if Resend is unset."""
    to_email = (invoice.email_to or (invoice.buyer_snapshot or {}).get("email") or "").strip()
    if not to_email:
        logger.warning("invoice_email_skipped_no_recipient invoice=%s", invoice.invoice_number)
        return False

    subject = (
        f"SalesNest invoice {invoice.invoice_number} "
        f"({(invoice.status or 'open').upper()})"
    )
    html = invoice_html(invoice)
    api_key = (settings.RESEND_API_KEY or "").strip()
    if not api_key:
        logger.info(
            "invoice_email_dev_log invoice=%s to=%s subject=%s",
            invoice.invoice_number,
            to_email,
            subject,
        )
        return False

    try:
        import resend

        resend.api_key = api_key
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_email],
                "subject": subject,
                "html": html,
            }
        )
        invoice.email_sent_at = _now()
        invoice.email_to = to_email
        logger.info("invoice_email_sent invoice=%s to=%s", invoice.invoice_number, to_email)
        return True
    except Exception:
        logger.exception("invoice_email_failed invoice=%s to=%s", invoice.invoice_number, to_email)
        return False


def invoice_to_out(invoice: Invoice, include_html: bool = False) -> dict[str, Any]:
    lines = normalize_line_items(list(invoice.line_items or []))
    payload = {
        "id": invoice.id,
        "invoice_number": invoice.invoice_number,
        "status": invoice.status,
        "currency": invoice.currency,
        "subtotal_cents": invoice.subtotal_cents,
        "tax_cents": invoice.tax_cents,
        "total_cents": invoice.total_cents,
        "amount_paid_cents": invoice.amount_paid_cents,
        "amount_due_cents": invoice.amount_due_cents,
        "period_start": invoice.period_start,
        "period_end": invoice.period_end,
        "issued_at": invoice.issued_at,
        "paid_at": invoice.paid_at,
        "hosted_invoice_url": invoice.hosted_invoice_url,
        "invoice_pdf_url": invoice.invoice_pdf_url,
        "seller": invoice.seller_snapshot or seller_snapshot(),
        "buyer": invoice.buyer_snapshot or {},
        "line_items": lines,
        "notes": invoice.notes,
        "email_sent_at": invoice.email_sent_at,
        "html": None,
    }
    if include_html:
        payload["html"] = invoice_html(invoice)
    return payload
