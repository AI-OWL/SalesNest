output "secret_ids" {
  description = "Map of logical secret name to Secret Manager secret_id"
  value = {
    for name in var.secret_names :
    name => google_secret_manager_secret.secret[name].secret_id
  }
}
