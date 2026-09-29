# ------------------------------------------------------------------------------
# Service account, instance template, and container bootstrap startup script
# ------------------------------------------------------------------------------
# Ops Agent: supported on Debian 12 (and other distros in Google's OS list), not on
# Container-Optimized OS — use COS built-in logging/monitoring instead of Ops Agent.

locals {
  network_tags      = length(var.network_tags) > 0 ? var.network_tags : [var.name]
  container_name    = replace(var.name, "/", "-")
  registry_host     = "${var.region}-docker.pkg.dev"
  secret_project    = coalesce(var.secret_project_id, var.project_id)
  docker_run_extras = trimspace(var.docker_extra_args)

  startup_script = <<-EOT
#!/bin/bash
set -euo pipefail
exec > >(tee /var/log/salesnest-startup.log | logger -t salesnest-startup -s 2>/dev/console) 2>&1

echo "[startup] start $(date -u +%Y-%m-%dT%H:%M:%SZ)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends docker.io ca-certificates curl jq

systemctl enable docker
systemctl start docker

# Artifact Registry: metadata access token (no gcloud SDK install).
metadata_access_token() {
  curl -sf -H "Metadata-Flavor: Google" \
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token" \
    | jq -r .access_token
}

echo "[startup] docker login ${local.registry_host}"
metadata_access_token | docker login -u oauth2accesstoken --password-stdin "${local.registry_host}"

# Env file for docker run. docker --env-file does not interpret quotes; one KEY=value per line.
install -d -m 0700 /opt/salesnest
APP_ENV="/opt/salesnest/app.env"
install -m 0600 /dev/null "$APP_ENV"

salesnest_append_env() {
  local key="$1"
  local val="$2"
  # printf writes literally; safe for $ and spaces. Values must be single-line (--env-file).
  printf '%s=%s\n' "$key" "$val" >>"$APP_ENV"
}

SECRET_PROJECT="${local.secret_project}"

salesnest_fetch_secret() {
  local env_name="$1"
  local secret_id="$2"
  local attempt token resp payload

  for attempt in 1 2 3; do
    token="$(metadata_access_token)" || token=""
    if [ -z "$token" ]; then
      echo "[startup] secret $env_name ($secret_id): metadata token unavailable (attempt $attempt/3)"
      sleep 5
      continue
    fi

    resp="$(curl -sf -H "Authorization: Bearer $token" \
      "https://secretmanager.googleapis.com/v1/projects/$SECRET_PROJECT/secrets/$secret_id/versions/latest:access" \
      2>/dev/null || true)"

    if [ -n "$resp" ]; then
      payload="$(printf '%s' "$resp" | jq -er '.payload.data // empty' 2>/dev/null | base64 -d 2>/dev/null || true)"
      if [ -n "$payload" ]; then
        if printf '%s' "$payload" | grep -q $'\n'; then
%{if var.fail_on_missing_secret~}
          echo "[startup] ERROR: secret env $env_name ($secret_id): value is multi-line, not supported by --env-file"
          exit 1
%{else~}
          echo "[startup] WARNING: secret env $env_name ($secret_id): value is multi-line, not supported by --env-file; skipping"
          return 0
%{endif~}
        fi
        salesnest_append_env "$env_name" "$payload"
        echo "[startup] secret env $env_name: loaded from Secret Manager secret $secret_id"
        return 0
      fi
    fi

    echo "[startup] secret env $env_name ($secret_id): fetch failed or empty (attempt $attempt/3)"
    sleep 5
  done

%{if var.fail_on_missing_secret~}
  echo "[startup] ERROR: secret env $env_name ($secret_id): unavailable after 3 attempts"
  exit 1
%{else~}
  echo "[startup] WARNING: secret env $env_name ($secret_id): unavailable; continuing without it"
%{endif~}
}

%{for key, value in var.env_vars~}
salesnest_append_env '${replace(key, "'", "'\\''")}' '${replace(value, "'", "'\\''")}'
%{endfor~}
%{for env_name, secret_id in var.secret_env~}
salesnest_fetch_secret '${replace(env_name, "'", "'\\''")}' '${replace(secret_id, "'", "'\\''")}'
%{endfor~}

IMAGE="${var.container_image}"
CONTAINER_NAME="${local.container_name}"
PORT=${var.container_port}
EXTRA_DOCKER_ARGS='${replace(local.docker_run_extras, "'", "'\\''")}'

docker system prune -f 2>/dev/null || true

pull_ok=false
for attempt in 1 2 3 4 5; do
  if docker pull "$IMAGE"; then
    pull_ok=true
    break
  fi
  echo "[startup] docker pull attempt $attempt/5 failed for $IMAGE; retrying in 10s…"
  sleep 10
done
if [ "$pull_ok" != true ]; then
  echo "[startup] ERROR: docker pull failed after 5 attempts: $IMAGE"
  exit 1
fi

docker stop "$CONTAINER_NAME" 2>/dev/null || true
docker rm "$CONTAINER_NAME" 2>/dev/null || true

ENV_FILE_ARGS=()
if [ -s "$APP_ENV" ]; then
  ENV_FILE_ARGS=(--env-file "$APP_ENV")
fi

# shellcheck disable=SC2086
docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
  -p "$PORT:$PORT" \
  "$${ENV_FILE_ARGS[@]}" \
  $EXTRA_DOCKER_ARGS \
  "$IMAGE"

%{if var.install_ops_agent~}
# Google Cloud Ops Agent — memory metrics for optional MIG memory autoscaling (after app is up).
curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
if ! bash add-google-cloud-ops-agent-repo.sh --also-install; then
  echo "[startup] WARNING: Google Cloud Ops Agent install failed; agent.googleapis.com/memory/percent_used will not be available"
fi
%{endif~}

${var.extra_startup_script}

echo "[startup] done $(date -u +%Y-%m-%dT%H:%M:%SZ)"
EOT
}

resource "google_service_account" "compute" {
  project      = var.project_id
  account_id   = substr(replace(lower("${var.name}-vm"), "_", "-"), 0, 30)
  display_name = "${var.name} GCE service account"
}

resource "google_project_iam_member" "artifact_registry_reader" {
  project = var.project_id
  role    = "roles/artifactregistry.reader"
  member  = "serviceAccount:${google_service_account.compute.email}"
}

# TODO: scope secretAccessor to specific secret IDs instead of project-wide.
resource "google_project_iam_member" "secret_accessor" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.compute.email}"
}

resource "google_project_iam_member" "log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.compute.email}"
}

resource "google_project_iam_member" "metric_writer" {
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.compute.email}"
}

resource "google_compute_instance_template" "main" {
  project      = var.project_id
  name_prefix  = "${var.name}-"
  machine_type = var.machine_type
  region       = var.region

  tags = local.network_tags

  labels = var.labels

  disk {
    source_image = var.boot_image
    auto_delete  = true
    boot         = true
    disk_type    = "pd-balanced"
    disk_size_gb = var.disk_size_gb
  }

  network_interface {
    network    = var.network
    subnetwork = var.subnetwork
  }

  metadata = {
    startup-script = local.startup_script
  }

  service_account {
    email  = google_service_account.compute.email
    scopes = ["cloud-platform"]
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  lifecycle {
    create_before_destroy = true
  }
}
