
variable "environment" {
  description = "The name of the deployment environement, dev, prod..."
  default     = "dev"
  type        = string
}

variable "region" {
  type = string
}

variable "app_name" {
  default = "emenu"
  type    = string
}

variable "repo_name" {
  default = "emenu-admin"
  type    = string
}

variable "ecs_container_port" {
  default = 80
  type    = number
}

variable "vpc_cidr" {
  description = "CIDR block for the shared VPC."
  type        = string
}

variable "public_subnets" {
  description = "Public subnet definitions for the shared VPC."
  type = list(object({
    name              = string
    cidr_block        = string
    availability_zone = string
  }))

  validation {
    condition     = length(var.public_subnets) == 2 && contains([for subnet in var.public_subnets : subnet.name], "public-a") && contains([for subnet in var.public_subnets : subnet.name], "public-b")
    error_message = "public_subnets must contain exactly two entries named public-a and public-b."
  }
}

variable "state_bucket" {
  description = "This account's Terraform state bucket (emenu-tfstate-<env>-<account-id>). Must match backend-<env>.hcl."
  type        = string
}

variable "initial_image_tag" {
  description = "it is only used when the ECS service is first created, afterwards the CI pipeline manages image updates."
  type        = string
}

variable "account_id" {
  description = "AWS account this environment lives in. Terraform refuses to run against any other account (allowed_account_ids)."
  type        = string
}

variable "domain_name" {
  description = "Custom domain for the admin app (prod: admin.emenu.au). null = no certificate, HTTP only on the ALB address (dev)."
  type        = string
  default     = null
}
