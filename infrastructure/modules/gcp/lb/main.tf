# ------------------------------------------------------------------------------
# Global external Application Load Balancer (EXTERNAL_MANAGED) + Certificate Manager
# ------------------------------------------------------------------------------

locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

resource "google_compute_global_address" "lb" {
  project = var.project_id
  name    = "${local.name_prefix}-lb-ip"
}

# --- Certificate Manager (DNS authorization) ---

resource "google_certificate_manager_dns_authorization" "domain" {
  for_each = toset(var.domains)

  project = var.project_id
  name    = "${local.name_prefix}-dnsauth-${replace(each.value, ".", "-")}"
  domain  = each.value
}

resource "google_certificate_manager_certificate" "main" {
  project = var.project_id
  name    = "${local.name_prefix}-cert"

  managed {
    domains = var.domains
    dns_authorizations = [
      for d in var.domains : google_certificate_manager_dns_authorization.domain[d].id
    ]
  }
}

resource "google_certificate_manager_certificate_map" "main" {
  project = var.project_id
  name    = "${local.name_prefix}-cert-map"
}

resource "google_certificate_manager_certificate_map_entry" "domain" {
  for_each = toset(var.domains)

  project      = var.project_id
  name         = "${local.name_prefix}-cert-entry-${replace(each.value, ".", "-")}"
  map          = google_certificate_manager_certificate_map.main.name
  certificates = [google_certificate_manager_certificate.main.id]
  hostname     = each.value
}

resource "google_compute_ssl_policy" "main" {
  project         = var.project_id
  name            = "${local.name_prefix}-ssl-policy"
  profile         = "MODERN"
  min_tls_version = "TLS_1_2"
}

# --- Global health checks (required for global backend services) ---

resource "google_compute_health_check" "frontend" {
  project             = var.project_id
  name                = "${local.name_prefix}-frontend-hc"
  check_interval_sec  = 30
  timeout_sec         = 5
  healthy_threshold   = 2
  unhealthy_threshold = 3

  http_health_check {
    port         = 3000
    request_path = "/"
  }
}

resource "google_compute_health_check" "backend" {
  project             = var.project_id
  name                = "${local.name_prefix}-backend-hc"
  check_interval_sec  = 30
  timeout_sec         = 5
  healthy_threshold   = 2
  unhealthy_threshold = 3

  http_health_check {
    port         = 8000
    request_path = "/health"
  }
}

resource "google_compute_health_check" "voice_agent" {
  project             = var.project_id
  name                = "${local.name_prefix}-voice-agent-hc"
  check_interval_sec  = 30
  timeout_sec         = 5
  healthy_threshold   = 2
  unhealthy_threshold = 3

  http_health_check {
    port         = 8080
    request_path = "/health"
  }
}

# --- Backend services ---

resource "google_compute_backend_service" "frontend" {
  project                         = var.project_id
  name                            = "${local.name_prefix}-frontend"
  protocol                        = "HTTP"
  port_name                       = "http"
  load_balancing_scheme           = "EXTERNAL_MANAGED"
  timeout_sec                     = var.backend_service_timeouts["frontend"]
  connection_draining_timeout_sec = var.connection_draining_timeouts["frontend"]

  health_checks = [google_compute_health_check.frontend.id]

  backend {
    group           = var.frontend_instance_group
    balancing_mode  = "UTILIZATION"
    max_utilization = 0.8
  }

  log_config {
    enable = var.enable_logging
  }
}

resource "google_compute_backend_service" "backend" {
  project                         = var.project_id
  name                            = "${local.name_prefix}-backend"
  protocol                        = "HTTP"
  port_name                       = "http"
  load_balancing_scheme           = "EXTERNAL_MANAGED"
  timeout_sec                     = var.backend_service_timeouts["backend"]
  connection_draining_timeout_sec = var.connection_draining_timeouts["backend"]

  health_checks = [google_compute_health_check.backend.id]

  backend {
    group           = var.backend_instance_group
    balancing_mode  = "UTILIZATION"
    max_utilization = 0.8
  }

  log_config {
    enable = var.enable_logging
  }
}

resource "google_compute_backend_service" "voice_agent" {
  project                         = var.project_id
  name                            = "${local.name_prefix}-voice-agent"
  protocol                        = "HTTP"
  port_name                       = "http"
  load_balancing_scheme           = "EXTERNAL_MANAGED"
  timeout_sec                     = var.backend_service_timeouts["voice_agent"]
  connection_draining_timeout_sec = var.connection_draining_timeouts["voice_agent"]

  health_checks = [google_compute_health_check.voice_agent.id]

  backend {
    group           = var.voice_agent_instance_group
    balancing_mode  = "UTILIZATION"
    max_utilization = 0.8
  }

  log_config {
    enable = var.enable_logging
  }
}

# --- URL maps ---

resource "google_compute_url_map" "main" {
  project         = var.project_id
  name            = "${local.name_prefix}-url-map"
  default_service = google_compute_backend_service.frontend.id

  host_rule {
    hosts        = ["*"]
    path_matcher = "main"
  }

  path_matcher {
    name            = "main"
    default_service = google_compute_backend_service.frontend.id

    path_rule {
      paths   = [var.api_path_pattern]
      service = google_compute_backend_service.backend.id
    }

    path_rule {
      paths   = ["/voice/*"]
      service = google_compute_backend_service.voice_agent.id
    }
  }
}

resource "google_compute_url_map" "http_redirect" {
  project = var.project_id
  name    = "${local.name_prefix}-http-redirect"

  default_url_redirect {
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}

# --- Proxies and forwarding rules ---

resource "google_compute_target_https_proxy" "main" {
  project         = var.project_id
  name            = "${local.name_prefix}-https-proxy"
  url_map         = google_compute_url_map.main.id
  certificate_map = "//certificatemanager.googleapis.com/${google_certificate_manager_certificate_map.main.id}"
  ssl_policy      = google_compute_ssl_policy.main.id
}

resource "google_compute_target_http_proxy" "http_redirect" {
  project = var.project_id
  name    = "${local.name_prefix}-http-proxy"
  url_map = google_compute_url_map.http_redirect.id
}

resource "google_compute_global_forwarding_rule" "https" {
  project               = var.project_id
  name                  = "${local.name_prefix}-https-fr"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "443"
  target                = google_compute_target_https_proxy.main.id
  ip_address            = google_compute_global_address.lb.address
}

resource "google_compute_global_forwarding_rule" "http" {
  project               = var.project_id
  name                  = "${local.name_prefix}-http-fr"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "80"
  target                = google_compute_target_http_proxy.http_redirect.id
  ip_address            = google_compute_global_address.lb.address
}
