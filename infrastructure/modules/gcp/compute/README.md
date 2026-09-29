# Module: GCP compute (MIG)

**What this module does:** Runs a Docker container on a regional managed instance group with autoscaling, mirroring the AWS `modules/aws/ec2` stack (launch template + ASG + target tracking).

| AWS | GCP (this module) |
|-----|-------------------|
| Launch template | `google_compute_instance_template` |
| Auto Scaling Group | `google_compute_region_instance_group_manager` + `google_compute_region_autoscaler` |
| ELB target group health check | `google_compute_health_check` + MIG `auto_healing_policies` |
| SSM Session Manager / Run Command | IAP TCP forwarding + OS Login (firewall in `modules/gcp/network`) |
| IAM instance profile | `google_service_account` attached to instances |

- **Service account:** Artifact Registry reader, Secret Manager accessor, log writer, metric writer.
- **Instance template:** Debian 12 (default `debian-cloud/debian-12`) for Ops Agent support, `pd-balanced` boot disk, shielded VM, startup script installs Docker and pulls the image.
- **Ops Agent:** Installed in startup for `agent.googleapis.com/memory/percent_used` when memory autoscaling is enabled.

Used by `gcpdev/.../services/frontend`. A later phase can add external HTTP(S) load balancing in front of the MIG named port.
