# ------------------------------------------------------------------------------
# Public hosted zone for salesnest.org — apply BEFORE ALB (ACM DNS validation)
# After apply: set your registrar NS records to output name_servers
# ------------------------------------------------------------------------------

module "zone" {
  source = "../../../../modules/aws/dns-hosted-zone"

  domain       = var.domain
  project_name = var.project_name
  environment  = var.environment
}
