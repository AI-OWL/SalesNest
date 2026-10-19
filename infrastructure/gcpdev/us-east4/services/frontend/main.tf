data "terraform_remote_state" "network" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/network"
  }
}

module "frontend" {
  source = "../../../../modules/gcp/compute"

  project_id            = var.project_id
  region                = var.region
  name                  = "${var.project_name}-${var.environment}-frontend"
  machine_type          = var.machine_type
  disk_size_gb          = 20
  container_image       = var.container_image
  container_port        = 3000
  health_check_path     = "/"
  # With one instance, any restart or failed health check leaves the LB with no
  # backend and every page returns 503.
  min_replicas          = 2
  max_replicas          = 3
  cpu_target            = 0.70
  memory_target_percent = null
  install_ops_agent     = false
  env_vars = {
    API_URL             = var.api_public_url
    NEXT_PUBLIC_API_URL = var.api_public_url
  }
  network      = data.terraform_remote_state.network.outputs.network
  subnetwork   = data.terraform_remote_state.network.outputs.subnetwork
  network_tags = data.terraform_remote_state.network.outputs.app_instance_target_tags
  zones        = length(var.zones) > 0 ? var.zones : null
}
