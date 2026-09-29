# ------------------------------------------------------------------------------
# Regional Docker Artifact Registry repositories (mirrors modules/aws/ecr)
# ------------------------------------------------------------------------------

locals {
  repository_ids = {
    for name in var.repositories :
    name => "${var.project_name}-${var.environment}-${name}"
  }
}

resource "google_artifact_registry_repository" "repo" {
  for_each = local.repository_ids

  project       = var.project_id
  location      = var.region
  repository_id = each.value
  format        = "DOCKER"
  description   = "SalesNest ${each.key} container images"

  labels = var.labels

  docker_config {
    # ECR image_tag_mutability = MUTABLE — tags may be overwritten on push.
    immutable_tags = false
  }

  # ECR lifecycle: expire when imageCountMoreThan N (any tag status).
  cleanup_policies {
    id     = "keep-last-${var.image_retention_count}"
    action = "DELETE"
    condition {
      tag_state = "ANY"
    }
    most_recent_versions {
      keep_count = var.image_retention_count
    }
  }
}
