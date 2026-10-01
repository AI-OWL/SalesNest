# ------------------------------------------------------------------------------
# Dev global HTTPS load balancer (us-east4): routes to regional MIGs
# ------------------------------------------------------------------------------

data "terraform_remote_state" "frontend" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/services/frontend"
  }
}

data "terraform_remote_state" "backend" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/services/backend"
  }
}

data "terraform_remote_state" "voice_agent" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/services/voice-agent"
  }
}

module "lb" {
  source = "../../../../modules/gcp/lb"

  project_id   = var.project_id
  project_name = var.project_name
  environment  = var.environment

  domains          = var.domains
  api_path_pattern = var.api_path_pattern

  frontend_instance_group    = data.terraform_remote_state.frontend.outputs.instance_group
  backend_instance_group     = data.terraform_remote_state.backend.outputs.instance_group
  voice_agent_instance_group = data.terraform_remote_state.voice_agent.outputs.instance_group

  backend_service_timeouts     = var.backend_service_timeouts
  connection_draining_timeouts = var.connection_draining_timeouts
  enable_logging               = var.enable_logging
}
