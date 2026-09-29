resource "google_compute_region_autoscaler" "main" {
  project = var.project_id
  name    = "${var.name}-autoscaler"
  region  = var.region
  target  = google_compute_region_instance_group_manager.main.id

  autoscaling_policy {
    min_replicas    = var.min_replicas
    max_replicas    = var.max_replicas
    cooldown_period = var.autoscaler_cooldown_sec

    cpu_utilization {
      target = var.cpu_target
    }

    dynamic "metric" {
      for_each = var.memory_target_percent != null ? [1] : []
      content {
        name   = "agent.googleapis.com/memory/percent_used"
        type   = "GAUGE"
        target = var.memory_target_percent
        filter = "metric.labels.state = \"used\""
      }
    }
  }
}
