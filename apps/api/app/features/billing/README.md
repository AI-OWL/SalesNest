# Billing (junior map)

This folder is the **payment pipeline**. Keep it simple:

| File | What it does |
|------|----------------|
| `catalog.py` | Plan prices and caps (Starter / Growth / Pro / Enterprise) |
| `entitlements.py` | Who is allowed to use the product (admin rooftop vs owner portfolio) |
| `stripe_client.py` | Talks to Stripe. Secrets never leave the server. |
| `service.py` | Checkout + portal + subscription snapshot for the UI |
| `webhook_service.py` | Stripe events → update plan, seats, invoices |
| `invoices.py` | SalesNest invoice HTML + email |
| `usage.py` | Voice / call-capture / Hatch totals for the current period |
| `agent.py` | LangGraph SSE stream. Blocked with HTTP 402 if the org is not paid. |
| `routes.py` | HTTP endpoints |
| `errors.py` | Writes failures to `processing_errors` |

## Who pays?

1. **Dealership admin** — pays for the rooftop they are assigned to (`billing_mode=dealership`).
2. **Group owner** — can pay once for several branches (`billing_mode=portfolio` + `location_ids`).
3. If the owner already covers a rooftop, the admin sees the inherited plan and cannot start a second checkout.

Access (`active` / `trialing`) is granted **only** in `webhook_service.py` after Stripe signature verification. The success page never turns the plan on.

## Apply the database change

Run `apps/api/migrations/billing_saas.sql` in the Supabase SQL editor (safe to re-run).

## Stripe dashboard

Point the webhook to:

`POST https://<api-host>/api/v1/stripe/webhook`

Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`.

Create **per-seat** prices (quantity = number of reps, minimum 3) and put the Price IDs in env:

```
STRIPE_PRICE_STARTER_MONTHLY=
STRIPE_PRICE_STARTER_ANNUAL=
STRIPE_PRICE_GROWTH_MONTHLY=
STRIPE_PRICE_GROWTH_ANNUAL=
STRIPE_PRICE_PRO_MONTHLY=
STRIPE_PRICE_PRO_ANNUAL=
```

Annual prices should already include the 10% prepay discount ($745.20 / $1,069.20 / $1,609.20 per seat).
