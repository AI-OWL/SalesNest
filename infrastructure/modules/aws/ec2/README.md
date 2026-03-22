# Module: EC2

**What this module does:** Creates a single EC2 instance that runs one Docker container from ECR, with IAM and user_data for ECR pull and SSM.

- **IAM role** for the instance: ECR read (pull images) and SSM (so AWS Run Command can run scripts on the instance).
- **Instance profile** attached to the instance.
- **User_data:** Installs Docker, logs in to ECR, pulls the given image, and runs a container on the given port. Idempotent on reboot.
- **EC2 instance:** Amazon Linux 2, in the given subnet with the given security groups, optional key pair and public IP.

Used by `services/backend/ec2` and `services/frontend/ec2`. GitHub Actions deploy uses SSM Send-Command to run a script on these instances to pull the latest image and restart the container.
