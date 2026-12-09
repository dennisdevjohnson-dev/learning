output "website_url" {
  description = "Stage 3: the EC2 website. Give it 2-3 minutes after the first apply."
  value       = var.enable_web ? "http://${module.web[0].public_ip}" : null
}

output "web_instance_id" {
  description = "Connect without SSH: aws ssm start-session --target <this id>"
  value       = var.enable_web ? module.web[0].instance_id : null
}

output "db_endpoint" {
  value = var.enable_web ? module.database[0].address : null
}

output "ecs_url" {
  description = "Stage 4: the container running on ECS. The service needs a minute or two to place its task."
  value       = var.enable_ecs ? module.ecs[0].url : null
}

output "entra_role_value" {
  description = "Stage 5: paste this as the value of an app role in the Entra enterprise app."
  value       = var.enable_entra ? module.entra[0].role_value : null
}
