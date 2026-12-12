
# Key info about core module, will be used by plaform module
output "vpc_id" {
  description = "The ID of the main VPC for the active environment."
  value       = module.core_infra.vpc_id
}

output "public_subnet_ids" {
  description = "List of public subnet IDs for the active environment."
  value       = module.core_infra.public_subnet_ids
}

output "alb_security_group_id" {
  description = "The ID of the ALB security group for the active environment."
  value       = module.core_infra.alb_security_group_id
}

output "fargate_security_group_id" {
  description = "The ID of the Fargate task security group for the active environment."
  value       = module.core_infra.fargate_security_group_id
}

output "public_subnet_a_id" {
  value = module.core_infra.public_subnet_a_id
}

output "public_subnet_b_id" {
  value = module.core_infra.public_subnet_b_id
}

output "ecr_repository_url" {
  description = "The URL of the ECR repository for the active environment."
  value       = module.core_infra.ecr_repository_url
}

output "ecr_repository_name" {
  description = "The name of the ECR repository for the active environment."
  value       = module.core_infra.ecr_repository_name
}

# Cognito Identity Pool 输出已移除，因为不再使用 Identity Pool
# output "cognito_identity_pool_id" 已移除

output "ecs_cluster_name" {
  description = "The name of the ECS cluster for the active environment."
  value       = module.platform_infra.ecs_cluster_name
}

output "ecs_service_name" {
  description = "The name of the ECS service for the active environment."
  value       = module.platform_infra.ecs_service_name
}

output "alb_dns_name" {
  description = "The dns name of alb, accessible if success"
  value       = module.platform_infra.alb_dns_name
}

output "alb_zone_id" {
  description = "Hosted zone ID of the ALB, for the admin.emenu.au alias A record."
  value       = module.platform_infra.alb_zone_id
}

output "cert_validation_records" {
  description = "CNAME records to add in the emenu.au zone (dev account) so ACM can validate the certificate. Empty in dev."
  value = [
    for o in flatten(aws_acm_certificate.admin[*].domain_validation_options) : {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  ]
}

output "admin_url" {
  description = "Where the admin app is served."
  value       = var.domain_name == null ? "http://${module.platform_infra.alb_dns_name}" : "https://${var.domain_name}"
}

# ECR Registry URL parameter for container deployment
resource "aws_ssm_parameter" "ssm_ecr_registry_url" {
  description = "ECR Registry URL for ${var.environment} environment"
  name        = "/${var.repo_name}/${var.environment}/ecr_registry_url"
  value       = module.core_infra.ecr_repository_url
  type        = "String"
  overwrite   = true
}
