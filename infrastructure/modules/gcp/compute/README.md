# Module: GCP compute (MIG)

**What this module does:** Runs a Docker container on a regional managed instance group with autoscaling, mirroring the AWS `modules/aws/ec2` stack (launch template + ASG + target tracking).

| AWS | GCP (this module) |
|-----|-------------------|
| Launch template | `google_compute_instance_template` |
| Auto Scaling Group | `google_compute_region_instance_group_manager` + `google_compute_region_autoscaler` |
| ELB target group health check | `google_compute_health_check` + MIG `auto_healing_policies` |
| SSM Session Manager / Run Command | IAP TCP forwarding + OS Login (firewall in `modules/gcp/network`) |
| IAM instance profile | `google_service_account` attached to instances |
| `aws ecr get-login-password` in user_data | Metadata access token + `docker login -u oauth2accesstoken` to `${region}-docker.pkg.dev` |
| SSM Parameter Store / Secrets fetch loop in user_data | Secret Manager `versions/latest:access` at boot into `/opt/salesnest/app.env` |

- **Service account:** Artifact Registry reader, Secret Manager accessor (project-wide today), log writer, metric writer.
- **Instance template:** Debian 12 (default `debian-cloud/debian-12`), `pd-balanced` boot disk, shielded VM.
- **Boot order:** install Docker → registry login → build `app.env` from `env_vars` + `secret_env` → pull image (retries) → `docker run` → optional Ops Agent → `extra_startup_script`.

### Container environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `env_vars` | `{}` | Plain env vars baked into the startup script (values appear in instance metadata; do not put secrets here). |
| `secret_env` | `{}` | Map of env name → Secret Manager **secret ID** (not the value). Latest version fetched at boot. |
| `secret_project_id` | `null` | Secret Manager project (defaults to `project_id`). |
| `fail_on_missing_secret` | `false` | If false, missing secrets log WARNING and boot continues; if true, ERROR and exit 1. |
| `docker_extra_args` | `""` | Extra `docker run` flags (e.g. `--shm-size=256m`). |

`docker run` uses `--env-file /opt/salesnest/app.env` only when that file is non-empty after env/secret assembly.

Used by `gcpdev/.../services/frontend`. A later phase can add external HTTP(S) load balancing in front of the MIG named port.
