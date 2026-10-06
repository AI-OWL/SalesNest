# ------------------------------------------------------------------------------
# Cloud DNS: salesnest.org (public), migrated from Route 53
# ------------------------------------------------------------------------------

resource "google_project_service" "dns" {
  project = var.project_id
  service = "dns.googleapis.com"

  disable_on_destroy = false
}

resource "google_dns_managed_zone" "salesnest_org" {
  name        = "${var.project_name}-${var.environment}-salesnest-org"
  dns_name    = var.dns_name
  description = "Public DNS zone for salesnest.org"
  visibility  = "public"

  depends_on = [google_project_service.dns]
}

resource "google_dns_record_set" "apex_a" {
  count = var.lb_ip != null ? 1 : 0

  managed_zone = google_dns_managed_zone.salesnest_org.name
  project      = var.project_id
  name         = var.dns_name
  type         = "A"
  ttl          = 300
  rrdatas      = [var.lb_ip]

  depends_on = [google_dns_managed_zone.salesnest_org]
}

resource "google_dns_record_set" "www_a" {
  count = var.lb_ip != null ? 1 : 0

  managed_zone = google_dns_managed_zone.salesnest_org.name
  project      = var.project_id
  name         = "www.${var.dns_name}"
  type         = "A"
  ttl          = 300
  rrdatas      = [var.lb_ip]

  depends_on = [google_dns_managed_zone.salesnest_org]
}

resource "google_dns_record_set" "from_route53" {
  for_each = local.dns_records

  managed_zone = google_dns_managed_zone.salesnest_org.name
  project      = var.project_id
  name         = each.value.name
  type         = each.value.type
  ttl          = each.value.ttl
  rrdatas      = each.value.rrdatas

  depends_on = [google_dns_managed_zone.salesnest_org]
}
