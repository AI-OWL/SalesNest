# Module: Route53

**What this module does:** Creates a public hosted zone for a domain and an A record (alias) pointing to the ALB.

- **Route53 hosted zone** for the given root domain (e.g. `salesnest.com`). You must delegate the domain to this zone by setting the zone’s name servers at your domain registrar.
- **A record:** Alias record for the given subdomain (e.g. `app` → `app.salesnest.com`) or apex, pointing to the ALB. Traffic for that name goes to the ALB.

Used by the `common/route53` stack, which reads the ALB’s DNS name and zone ID from remote state. After apply, set the NS records at your registrar to the module’s `name_servers` output.
