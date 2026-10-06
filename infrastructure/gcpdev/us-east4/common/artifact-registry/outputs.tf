output "repository_urls" {
  description = "Docker repository URL prefixes by service (append :tag)"
  value       = module.artifact_registry.repository_urls
}

output "repository_ids" {
  description = "Full Artifact Registry resource names for IAM (github-oidc artifact_registry_repos)"
  value       = module.artifact_registry.repository_ids
}
