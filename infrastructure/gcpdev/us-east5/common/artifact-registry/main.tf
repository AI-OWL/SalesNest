# ------------------------------------------------------------------------------
# Dev Artifact Registry (us-east5): backend, frontend, voice-agent Docker repos
# ------------------------------------------------------------------------------

module "artifact_registry" {
  source = "../../../../modules/gcp/artifact-registry"

  project_id            = var.project_id
  region                = var.region
  project_name          = var.project_name
  environment           = var.environment
  repositories          = ["backend", "frontend", "voice-agent"]
  image_retention_count = 10
}
