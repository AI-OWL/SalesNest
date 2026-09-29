output "secret_ids" {
  description = "Map of logical name to Secret Manager secret_id"
  value       = module.secrets.secret_ids
}
