# Two copies of the AWS provider: the same account, different regions.
# Credentials come from the environment: AWS_PROFILE=emenu-prod when applying by hand.

# Default provider: the S3 bucket and CloudFront.
provider "aws" {
  region = "ap-southeast-2"

  # Refuse to run against any other account, e.g. if the dev profile is active by mistake.
  allowed_account_ids = [var.account_id]

  default_tags {
    tags = local.tags
  }
}

# CloudFront only accepts ACM certificates from us-east-1, so the certificate
# resources use this provider (provider = aws.us_east_1).
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  allowed_account_ids = [var.account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  # Added to every resource that supports tags, so costs and resources are easy to find.
  tags = {
    Project     = "emenu"
    Component   = "admin"
    Environment = "prod"
    ManagedBy   = "terraform"
  }
}
