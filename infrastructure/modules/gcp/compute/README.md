# Module: GCP compute (MIG)

**What this module does:** Runs a Docker container on a regional managed instance group with autoscaling, mirroring the AWS `modules/aws/ec2` stack (launch template + ASG + target tracking).

| AWS | GCP (this module) |
|-----|-------------------|
| Launch template | `google_compute_instance_template` |
| Auto Scaling Group | `google_compute_region_instance_group_manager` + `google_compute_region_autoscaler` |
| ELB target group health check | `google_compute_region_health_check` + MIG `auto_healing_policies` |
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

### MIG auto-healing health check

Regional `google_compute_region_health_check` probes `health_check_path` on `container_port`. Tune with `health_check_interval_sec` (default 10), `health_check_timeout_sec` (default 5, must be &lt; interval), `health_check_healthy_threshold` (default 2), and `health_check_unhealthy_threshold` (default 3). `health_check_initial_delay_sec` delays auto-healing on new instances. Global load balancer health checks are separate (see `modules/gcp/lb`).

### Autoscaling

- **MIG size:** `target_size` is set to `min_replicas` for initial creation; `google_compute_region_autoscaler` adjusts size between `min_replicas` and `max_replicas`. Terraform ignores changes to `target_size` on the MIG so apply does not fight the autoscaler (GCP error 412 on resize).
- **CPU:** `cpu_target` is a fraction (0–1), same as GCE CPU utilization autoscaling.
- **Memory (optional):** When `memory_target_percent` is set (1–100), the regional autoscaler also tracks Ops Agent `agent.googleapis.com/memory/percent_used` with `type = GAUGE` and `filter = metric.labels.state = "used"` so only **used** RAM is scaled on (without the filter, Monitoring sums all `state` labels). The gauge **target** is the percent value directly (e.g. `75` for 75% used memory). Requires `install_ops_agent = true`.
- **Cooldown:** `autoscaler_cooldown_sec` (default 300) is the minimum time between scale events; set high enough to cover boot + health checks (backend uses 600).

### Rolling updates (regional MIG)

`distribution_policy_zones` defaults to up to **three** UP zones from `google_compute_zones` (or `var.zones` when set). For regional groups, Google requires `maxSurge` fixed to be **0** or **≥ number of zones** ([regional MIG updates](https://cloud.google.com/compute/docs/instance-groups/rolling-out-updates-to-managed-instance-groups#regional_mig)). This module sets `update_max_surge` (default **3**) on `update_policy.max_surge_fixed`, with `max_unavailable_fixed = 0` (surge-only, no downtime during replace). `minimal_action = REPLACE`, `type = PROACTIVE`, and `instance_redistribution_type = PROACTIVE` match template-only rollouts. A plan-time `check` enforces `update_max_surge == 0 || update_max_surge >= len(distribution_zones)`.

Used by `gcpdev/.../services/frontend`, `backend`, and `voice-agent`. A later phase can add external HTTP(S) load balancing in front of the MIG named port.
