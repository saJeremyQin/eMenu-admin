terraform {
  # same as CI (terraform_version in the workflow); S3 native locking needs >= 1.10.
  required_version = ">= 1.17"
  # Same constraint as eMenu-backend (infra/main, infra/bootstrap); the committed
  # .terraform.lock.hcl pins the exact version, 6.73.0 in both repos.
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.73"
    }
  }
}

provider "aws" {
  region              = var.region
  allowed_account_ids = [var.account_id]
}

module "core_infra" {
  source = "./modules/core"

  region         = var.region
  environment    = var.environment
  app_name       = var.app_name
  repo_name      = var.repo_name
  state_bucket   = var.state_bucket
  vpc_cidr       = var.vpc_cidr
  public_subnets = var.public_subnets
}

# HTTPS for prod (admin.emenu.au). Dev leaves domain_name null: no certificate, plain HTTP on the ALB address.
# The certificate sits outside module.platform_infra so turning the platform off and on keeps it.
# The emenu.au zone is in the dev account, so the validation CNAME (output cert_validation_records)
# is added there by hand; the validation resource waits until ACM sees it.
resource "aws_acm_certificate" "admin" {
  count             = var.domain_name == null ? 0 : 1
  domain_name       = var.domain_name
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate_validation" "admin" {
  count           = var.domain_name == null ? 0 : 1
  certificate_arn = aws_acm_certificate.admin[0].arn
}

module "platform_infra" {
  source = "./modules/platform"

  app_name    = var.app_name
  repo_name   = var.repo_name
  environment = var.environment

  container_image = "${module.core_infra.ecr_repository_url}:${var.initial_image_tag}"
  container_port  = var.ecs_container_port

  vpc_id        = module.core_infra.vpc_id
  alb_sg_id     = module.core_infra.alb_security_group_id
  fargate_sg_id = module.core_infra.fargate_security_group_id

  public_subnet_a_id = module.core_infra.public_subnet_a_id
  public_subnet_b_id = module.core_infra.public_subnet_b_id

  # enable_https comes from tfvars, so it is known at plan time (count and dynamic blocks need that);
  # the ARN is only known after the certificate is validated.
  enable_https    = var.domain_name != null
  certificate_arn = one(aws_acm_certificate_validation.admin[*].certificate_arn)
}