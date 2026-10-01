# ------------------------------------------------------------------------------
# Record sets derived from route53-backup.json (not committed). Values are taken
# from the export unchanged except MX/CNAME targets get a trailing dot if missing.
# ------------------------------------------------------------------------------

locals {
  route53_sets = jsondecode(file("${path.module}/route53-backup.json")).ResourceRecordSets

  route53_by_key = merge([
    for r in local.route53_sets : {
      "${replace(trimsuffix(r.Name, "."), ".", "_")}_${r.Type}" = r
    }
    if !(r.Name == var.dns_name && contains(["NS", "SOA"], r.Type))
    && !contains(keys(r), "AliasTarget")
  ]...)

  dns_records = {
    for key, r in local.route53_by_key : key => {
      name = r.Name
      type = r.Type
      ttl  = r.TTL
      rrdatas = (
        r.Type == "CNAME" ? [
          for rr in r.ResourceRecords :
          endswith(rr.Value, ".") ? rr.Value : "${rr.Value}."
          ] : r.Type == "MX" ? [
          for rr in r.ResourceRecords :
          format(
            "%s %s",
            regex("^([0-9]+)\\s+(.+)$", trimspace(rr.Value))[0],
            endswith(regex("^([0-9]+)\\s+(.+)$", trimspace(rr.Value))[1], ".") ? regex("^([0-9]+)\\s+(.+)$", trimspace(rr.Value))[1] : "${regex("^([0-9]+)\\s+(.+)$", trimspace(rr.Value))[1]}."
          )
          ] : [
          for rr in r.ResourceRecords : rr.Value
        ]
      )
    }
  }
}
