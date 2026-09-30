# ------------------------------------------------------------------------------
# Dev network (us-east4): VPC via shared module
# ------------------------------------------------------------------------------

module "network" {
  source = "../../../modules/gcp/network"

  project_id               = var.project_id
  name                     = "${var.project_name}-${var.environment}-network"
  region                   = var.region
  subnet_cidr              = var.subnet_cidr
  app_ports                = var.app_ports
  app_instance_target_tags = var.app_instance_target_tags
  iap_tunnel_ports         = var.iap_tunnel_ports
  enable_nat               = var.enable_nat
}
