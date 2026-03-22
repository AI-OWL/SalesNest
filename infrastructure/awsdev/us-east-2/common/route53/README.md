# Stack: Route53 alias (common)

**What this does:** Creates an **alias A record** in the existing public zone (from **`dns-zone`**) pointing to the **ALB**.

**Does not** create a hosted zone (that is `common/dns-zone`).

**Depends on:** `dns-zone` (zone + registrar NS delegation) and **`alb`** (load balancer must exist).

**Apply order:** `dns-zone` → … → `alb` → **this stack**.

## Variables

- `domain` — Must match the zone in `dns-zone` (e.g. `salesnest.org`).
- `record_name` — `""` = apex `salesnest.org`. Use `www` for `www.salesnest.org` (add a second apply with a second module instance if you need both apex and `www` without SAN overlap issues — usually the ALB cert includes both via `certificate_subject_alternative_names` in the **alb** stack).

## Migrating from the old `route53` module (zone + alias in one state)

If this state previously managed `aws_route53_zone`:

1. Apply **`dns-zone`** and move the zone resource into that state, **or** import the existing zone into `dns-zone` and remove it from this state (`terraform state rm`).
2. Apply **`alb`** with `route53_zone_id` wired to the zone (already uses remote state).
3. Apply this stack — only the alias record should be created here.

See `docs/DOMAIN_HTTPS_APPLY.md` at repo root for the full order.
