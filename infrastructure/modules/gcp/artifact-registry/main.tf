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

  cleanup_policy_dry_run = var.cleanup_policy_dry_run

  docker_config {
    # ECR image_tag_mutability = MUTABLE — tags may be overwritten on push.
    immutable_tags = false
  }

  # ECR lifecycle (keep last N): broad delete + keep most recent versions (keep wins on overlap).
  cleanup_policies {
    id     = "delete-all"
    action = "DELETE"
    condition {
      tag_state = "ANY"
    }
  }

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = var.image_retention_count
    }
  }
}
