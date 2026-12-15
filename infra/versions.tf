terraform {
  # Same as eMenu-backend and emenu-web. S3 native state locking needs >= 1.10.
  required_version = ">= 1.17"

  # The committed .terraform.lock.hcl pins the exact version (6.73.0, as in the other repos).
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.73"
    }
  }
}
