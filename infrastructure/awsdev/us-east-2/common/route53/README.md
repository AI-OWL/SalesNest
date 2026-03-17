# Stack: Route53 (common)

**What this Terraform does:** Creates a public hosted zone for your domain and an A record (alias) pointing a subdomain (e.g. `app`) to the ALB.

It reads the ALB DNS name and zone ID from the **alb** remote state and calls the **route53** module. You must pass `domain` (e.g. `yourdomain.com`) and optionally `record_name` (e.g. `app` for `app.yourdomain.com`). After apply, delegate the domain to this zone by setting the NS records at your registrar to the output `name_servers`.

**Depends on:** ALB (and thus network, security-groups, EC2).

**Apply order:** After ALB. Then configure your registrar with the zone’s name servers.
