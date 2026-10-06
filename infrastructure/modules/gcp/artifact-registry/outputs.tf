output "repository_urls" {
  description = "Map of short repository name to docker.pkg.dev URL prefix (append :tag for container_image)"
  value = {
    for name, repo_id in local.repository_ids :
    name => "${var.region}-docker.pkg.dev/${var.project_id}/${repo_id}"
  }
}

output "repository_ids" {
  description = "Map of short repository name to full Artifact Registry resource name (for github-oidc artifact_registry_repos)"
  value = {
    for name, repo_id in local.repository_ids :
    name => "projects/${var.project_id}/locations/${var.region}/repositories/${repo_id}"
  }
}
