# Module: Application Load Balancer

**What this module does:** Creates an Application Load Balancer and path-based routing to backend and frontend.

- **ALB** in the given public subnets, with the given ALB security group. Listens on port 80 (HTTP).
- **Backend target group:** Port 8000 (configurable), health check `GET /health`. Requests matching the path pattern (e.g. `/api/*`) are forwarded here.
- **Frontend target group:** Port 3000 (configurable), health check `GET /`. All other requests are forwarded here (default action).
- **Listener rule:** One rule forwards the configured path pattern (e.g. `/api/*`) to the backend target group.
- **Target group attachments:** Registers the given backend and frontend EC2 instance IDs with the corresponding target groups.

Used by the `common/alb` stack. The backend app should expose a `GET /health` endpoint so the ALB can mark the instance healthy.
