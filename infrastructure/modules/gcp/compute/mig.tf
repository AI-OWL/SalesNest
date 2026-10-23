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

check "update_max_surge_regional_zones" {
  assert {
    condition     = var.update_max_surge == 0 || var.update_max_surge >= length(local.distribution_zones)
    error_message = "update_max_surge must be 0 or >= the number of distribution_policy_zones (${length(local.distribution_zones)}); regional MIGs require maxSurge 0 or at least one surge per zone."
  }
}

check "update_max_unavailable_when_no_surge" {
  assert {
    condition = (
      var.update_max_surge > 0
      || var.update_max_unavailable >= length(local.distribution_zones)
    )
    error_message = "When update_max_surge is 0, update_max_unavailable must be >= distribution_policy_zones (${length(local.distribution_zones)})."
  }
}

resource "google_compute_region_health_check" "main" {
  project = var.project_id
  name    = "${var.name}-hc"
  region  = var.region

  http_health_check {
    port         = var.container_port
    request_path = var.health_check_path
  }

  check_interval_sec  = var.health_check_interval_sec
  timeout_sec         = var.health_check_timeout_sec
  healthy_threshold   = var.health_check_healthy_threshold
  unhealthy_threshold = var.health_check_unhealthy_threshold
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
    type                         = var.update_policy_type
    minimal_action               = "REPLACE"
    max_surge_fixed              = var.update_max_surge
    max_unavailable_fixed        = var.update_max_unavailable
    instance_redistribution_type = "PROACTIVE"
  }

  lifecycle {
    create_before_destroy = true
    # Autoscaler owns size after create; API returns 412 if Terraform changes target_size on an autoscaled MIG.
    ignore_changes = [target_size]
  }
}
