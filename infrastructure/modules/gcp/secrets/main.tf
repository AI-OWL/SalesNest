# ------------------------------------------------------------------------------
# Secret Manager secret containers only (no versions / no values in Terraform)
# ------------------------------------------------------------------------------

resource "google_secret_manager_secret" "secret" {
  for_each = toset(var.secret_names)

  project   = var.project_id
  secret_id = "${var.project_name}-${var.environment}-${each.value}"

  labels = var.labels

  replication {
    dynamic "auto" {
      for_each = var.replication_automatic ? [1] : []
      content {}
    }

    dynamic "user_managed" {
      for_each = var.replication_automatic ? [] : [1]
      content {
        dynamic "replicas" {
          for_each = var.replication_locations
          content {
            location = replicas.value
          }
        }
      }
    }
  }
}
