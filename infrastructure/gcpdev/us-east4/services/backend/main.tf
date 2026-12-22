data "terraform_remote_state" "network" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket_name
    prefix = "gcpdev/us-east4/network"
  }
}

locals {
  secret_env_var_names = [
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_JWT_SECRET",
    "DIRECT_URL",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "SERPER_API_KEY",
    "ZENSERP_API_KEY",
    "BRAVE_API_KEY",
    "CREDENTIALS_ENCRYPTION_KEY",
    "HUBSPOT_CLIENT_SECRET",
    "SALESFORCE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "FIREBASE_WEB_API_KEY",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "VOICE_AGENT_INTERNAL_SECRET",
    "DEEPGRAM_API_KEY",
    "ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN",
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

# Private store for Flock Drop photos and videos. The container disk is wiped
# on every MIG roll, so bytes live here. The bucket is created once manually;
# if apply says it already exists, import google_storage_bucket.deal_feed with
# id salesnest-dev-deal-feed.
resource "google_storage_bucket" "deal_feed" {
  project                     = var.project_id
  name                        = "salesnest-${var.environment}-deal-feed"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = false
  }
}

resource "google_storage_bucket_iam_member" "deal_feed_backend" {
  bucket = google_storage_bucket.deal_feed.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${module.backend.service_account_email}"
}

# Private store for Training Hub practice-call recordings (rep + AI customer audio).
# Created once manually; if apply says it already exists, import
# google_storage_bucket.training_recordings with id salesnest-dev-training-recordings.
resource "google_storage_bucket" "training_recordings" {
  project                     = var.project_id
  name                        = "salesnest-${var.environment}-training-recordings"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = false
  }
}

resource "google_storage_bucket_iam_member" "training_recordings_backend" {
  bucket = google_storage_bucket.training_recordings.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${module.backend.service_account_email}"
}

module "backend" {
  source = "../../../../modules/gcp/compute"

  project_id                       = var.project_id
  region                           = var.region
  name                             = "${var.project_name}-${var.environment}-backend"
  machine_type                     = var.machine_type
  # 40GB is enough for the API image; 80GB × surge=3 blew the regional SSD_TOTAL_GB
  # quota and left the LB with zero healthy backends.
  disk_size_gb                     = 40
  container_image                  = var.container_image
  container_port                   = 8000
  health_check_path                = "/health"
  health_check_initial_delay_sec   = 600
  health_check_interval_sec        = 30
  health_check_timeout_sec         = 10
  health_check_unhealthy_threshold = 5
  # With one instance, any restart or failed health check leaves the LB with no
  # backend and every /api call returns 503.
  min_replicas                     = 2
  max_replicas                     = 3
  # No surge VMs (SSD_TOTAL_GB=300). Deploys use scripts/gcp/roll-backend-mig.sh
  # (one instance at a time). OPPORTUNISTIC avoids proactive multi-VM wipes.
  update_max_surge                 = 0
  update_max_unavailable           = 3
  update_policy_type               = "OPPORTUNISTIC"
  cpu_target                       = 0.70
  memory_target_percent            = 75
  autoscaler_cooldown_sec          = 600
  install_ops_agent                = true
  fail_on_missing_secret           = var.fail_on_missing_secret
  docker_extra_args                = ""
  env_vars = merge(var.app_env_vars, {
    GCS_MEDIA_BUCKET      = google_storage_bucket.deal_feed.name
    GCS_RECORDINGS_BUCKET = google_storage_bucket.training_recordings.name
  })
  secret_env                       = local.secret_env
  network                          = data.terraform_remote_state.network.outputs.network
  subnetwork                       = data.terraform_remote_state.network.outputs.subnetwork
  network_tags                     = data.terraform_remote_state.network.outputs.app_instance_target_tags
  zones                            = length(var.zones) > 0 ? var.zones : null
}
