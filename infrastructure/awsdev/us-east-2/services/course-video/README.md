# course-video stack (retired)

The Hatch course-video pipeline was removed from the application. All AWS resources
for this stack were destroyed manually; Terraform state for this key is empty.

This directory is kept so the S3 backend key remains documented. `main.tf` defines
no resources — `terraform plan` should report no changes.

Do not re-apply this stack without an explicit decision to recreate infrastructure.

Historical module source (unused): `infrastructure/modules/aws/course-video/`.
