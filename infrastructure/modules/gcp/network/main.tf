# ------------------------------------------------------------------------------
# Custom-mode VPC, regional subnet, firewall, optional Cloud NAT
# ------------------------------------------------------------------------------

resource "google_compute_network" "main" {
  project                 = var.project_id
  name                    = var.name
  auto_create_subnetworks = false
  routing_mode            = "REGIONAL"
}

resource "google_compute_subnetwork" "main" {
  project       = var.project_id
  name          = "${var.name}-subnet"
  ip_cidr_range = var.subnet_cidr
  region        = var.region
  network       = google_compute_network.main.id

  private_ip_google_access = true
}

# Google Cloud Load Balancing health check probe ranges.
resource "google_compute_firewall" "allow_lb_health_checks" {
  project = var.project_id
  name    = "${var.name}-allow-lb-health-checks"
  network = google_compute_network.main.name

  description = "Allow Google health check probes to app ports"

  direction = "INGRESS"

  allow {
    protocol = "tcp"
    ports    = [for p in var.app_ports : tostring(p)]
  }

  source_ranges = [
    "130.211.0.0/22",
    "35.191.0.0/16",
  ]

  target_tags = var.app_instance_target_tags
}

# TCP via Identity-Aware Proxy (IAP) tunnel forwarding.
resource "google_compute_firewall" "allow_iap_ssh" {
  project = var.project_id
  name    = "${var.name}-allow-iap-ssh"
  network = google_compute_network.main.name

  description = "IAP TCP forwarding"

  direction = "INGRESS"

  allow {
    protocol = "tcp"
    ports    = var.iap_tunnel_ports
  }

  source_ranges = ["35.235.240.0/20"]

  target_tags = var.app_instance_target_tags
}

resource "google_compute_router" "main" {
  count   = var.enable_nat ? 1 : 0
  project = var.project_id
  name    = "${var.name}-router"
  region  = var.region
  network = google_compute_network.main.id
}

resource "google_compute_router_nat" "main" {
  count   = var.enable_nat ? 1 : 0
  project = var.project_id
  name    = "${var.name}-nat"
  region  = var.region
  router  = google_compute_router.main[0].name

  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"

  log_config {
    enable = true
    filter = "ERRORS_ONLY"
  }
}
