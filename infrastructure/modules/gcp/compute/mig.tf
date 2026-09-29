data "google_compute_zones" "available" {
  project = var.project_id
  region  = var.region
  status  = "UP"
}

locals {
  distribution_zones = var.zones != null ? var.zones : slice(
    data.google_compute_zones.available.names,
    0,
    min(3, length(data.google_compute_zones.available.names))
  )
}

resource "google_compute_region_health_check" "main" {
  project = var.project_id
  name    = "${var.name}-hc"
  region  = var.region

  http_health_check {
    port         = var.container_port
    request_path = var.health_check_path
  }

  check_interval_sec  = 10
  timeout_sec         = 5
  healthy_threshold   = 2
  unhealthy_threshold = 3
}

resource "google_compute_region_instance_group_manager" "main" {
  project            = var.project_id
  name               = var.name
  base_instance_name = var.name
  region             = var.region
  target_size        = var.min_replicas

  distribution_policy_zones = local.distribution_zones

  version {
    instance_template = google_compute_instance_template.main.self_link
  }

  named_port {
    name = "http"
    port = var.container_port
  }

  auto_healing_policies {
    health_check      = google_compute_region_health_check.main.id
    initial_delay_sec = var.health_check_initial_delay_sec
  }

  update_policy {
    type                         = "PROACTIVE"
    minimal_action               = "REPLACE"
    max_surge_fixed              = 1
    max_unavailable_fixed        = 0
    instance_redistribution_type = "PROACTIVE"
  }

  lifecycle {
    create_before_destroy = true
  }
}
