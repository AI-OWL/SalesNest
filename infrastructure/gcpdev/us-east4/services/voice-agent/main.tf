data "terraform_remote_state" "network" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/network"
  }
}

locals {
  secret_env_var_names = [
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "VOICE_AGENT_INTERNAL_SECRET",
    "OPENAI_API_KEY",
    "DEEPGRAM_API_KEY",
  ]

  secret_env = {
    for name in local.secret_env_var_names :
    name => "${var.project_name}-${var.environment}-${name}"
  }
}

check "app_env_vars_disjoint_from_secrets" {
  assert {
    condition     = length(setintersection(keys(var.app_env_vars), local.secret_env_var_names)) == 0
    error_message = "app_env_vars must not use secret env keys: ${join(", ", local.secret_env_var_names)}"
  }
}

module "voice_agent" {
  source = "../../../../modules/gcp/compute"

  project_id                     = var.project_id
  region                         = var.region
  name                           = "${var.project_name}-${var.environment}-voice-agent"
  machine_type                   = "e2-small"
  disk_size_gb                   = 40
  container_image                = var.container_image
  container_port                 = 8080
  health_check_path              = "/health"
  health_check_initial_delay_sec = 600
  min_replicas                   = 1
  max_replicas                   = var.max_replicas
  cpu_target                     = 0.70
  memory_target_percent          = 75
  autoscaler_cooldown_sec        = 600
  install_ops_agent              = true
  fail_on_missing_secret         = var.fail_on_missing_secret
  docker_extra_args              = var.docker_extra_args
  env_vars                       = var.app_env_vars
  secret_env                     = local.secret_env
  network                        = data.terraform_remote_state.network.outputs.network
  subnetwork                     = data.terraform_remote_state.network.outputs.subnetwork
  network_tags                   = data.terraform_remote_state.network.outputs.app_instance_target_tags
  zones                          = length(var.zones) > 0 ? var.zones : null
}
