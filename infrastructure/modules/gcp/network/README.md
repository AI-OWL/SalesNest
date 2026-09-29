# Module: GCP network

Custom-mode VPC, regional subnet, firewall rules for load balancer health checks and IAP TCP forwarding, and optional Cloud NAT.

### IAP TCP forwarding

The `allow_iap_ssh` firewall rule (name kept for stable state) permits ingress **only** from `35.235.240.0/20`, Google’s IAP tunnel proxy range—not the public internet—so opening app debug ports here does **not** expose those services to arbitrary clients on the internet. Users still reach VMs through `gcloud compute start-iap-tunnel` (or equivalent) after IAM allows it.

Callers need permission to use IAP tunnels on the target resource, typically the **IAP-secured Tunnel User** role (`roles/iap.tunnelResourceAccessor`) on the project or instance, in addition to whatever OS-level access they use on the forwarded port (for example SSH on port 22).

Configure allowed destination ports with `iap_tunnel_ports` (default `["22"]` in the module).

Used by `gcpdev/.../network` and referenced by compute service stacks via shared VPC outputs and matching `app_instance_target_tags`.
