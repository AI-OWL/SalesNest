module "ecr" {
  source                = "../../../../../modules/aws/ecr"
  project_name          = var.project_name
  environment           = var.environment
  repository_name       = "voice-agent"
  image_retention_count = 10
}
