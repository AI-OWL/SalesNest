# ------------------------------------------------------------------------------
# Service account, instance template, and container bootstrap startup script
# ------------------------------------------------------------------------------
# Ops Agent: supported on Debian 12 (and other distros in Google's OS list), not on
# Container-Optimized OS — use COS built-in logging/monitoring instead of Ops Agent.

locals {
  network_tags   = length(var.network_tags) > 0 ? var.network_tags : [var.name]
  container_name = replace(var.name, "/", "-")
  registry_host  = "${var.region}-docker.pkg.dev"

  startup_script = <<-EOT
#!/bin/bash
set -euo pipefail
exec > >(tee /var/log/salesnest-startup.log | logger -t salesnest-startup -s 2>/dev/console) 2>&1

echo "[startup] start $(date -u +%Y-%m-%dT%H:%M:%SZ)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends docker.io ca-certificates curl gnupg

systemctl enable docker
systemctl start docker

# Artifact Registry: configure Docker credential helper (GCE service account via metadata).
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg
echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" \
  > /etc/apt/sources.list.d/google-cloud-sdk.list
apt-get update -y
apt-get install -y --no-install-recommends google-cloud-cli
gcloud auth configure-docker ${local.registry_host} --quiet

IMAGE="${var.container_image}"
CONTAINER_NAME="${local.container_name}"
PORT=${var.container_port}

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
docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
  -p "$PORT:$PORT" \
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
