output "network" {
  description = "Self link of the VPC network"
  value       = module.network.network
}

output "subnetwork" {
  description = "Self link of the regional subnet"
  value       = module.network.subnetwork
}

output "network_name" {
  description = "Name of the VPC network"
  value       = module.network.network_name
}

output "subnetwork_name" {
  description = "Name of the regional subnet"
  value       = module.network.subnetwork_name
}

output "app_instance_target_tags" {
  description = "Network tags used by VPC firewall rules for app instances"
  value       = var.app_instance_target_tags
}
