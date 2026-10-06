# Module: GCP global external Application Load Balancer

HTTPS termination and path-based routing for regional MIG backends (`EXTERNAL_MANAGED`), mirroring `modules/aws/alb`.

| AWS | GCP (this module) |
|-----|-------------------|
| `aws_lb` (ALB) | Global forwarding rules + `EXTERNAL_MANAGED` backend services |
| ACM + Route53 validation | Certificate Manager managed cert + DNS authorizations |
| `aws_lb_listener` HTTPS / HTTP redirect | `google_compute_target_https_proxy` + separate redirect `url_map` / HTTP proxy |
| `aws_lb_target_group` × 3 | `google_compute_backend_service` × 3 → regional `instanceGroups` URLs |
| Target group health checks | Global `google_compute_health_check` (ports 3000 / 8000 / 8080) |
| Listener rules `/api/*`, `/voice/*` | `google_compute_url_map` `path_rule` |
| `idle_timeout = 60` (ALB) | `timeout_sec` on backend services (defaults: frontend/voice 60s, backend 600s) |

**Routing:** default → frontend; `api_path_pattern` (default `/api/*`) → backend; `/voice/*` → voice-agent. HTTP :80 → HTTPS 301 (no query strip).

**APIs:** Enable `compute.googleapis.com` and `certificatemanager.googleapis.com` on the project.

### Cutover (DNS)

1. Apply this module and read `dns_authorization_records` — add each **CNAME** at your DNS provider (do not change the public A record yet).
2. Wait until the Certificate Manager certificate is **ACTIVE** (can take up to ~60 minutes after DNS propagates).
3. Test with the reserved `lb_ip_address` and a `Host:` header matching your domain (`curl -vk --resolve salesnest.org:443:IP https://salesnest.org/`).
4. Only then point the public **A** record(s) at `lb_ip_address`.

**Firewall:** Instance health checks from Google probes must reach MIG ports; the VPC module’s `allow_lb_health_checks` rule (130.211.0.0/22, 35.191.0.0/16) should cover global LB probes to backend ports. Global external Application Load Balancers do **not** use a regional proxy-only subnet (that applies to regional external / internal managed LBs).

Used by `gcpdev/us-east4/common/lb`.
