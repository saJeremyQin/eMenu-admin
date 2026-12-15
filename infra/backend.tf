# State backend, configured with -backend-config=backend-prod.hcl.
# The state key still ends in /core/: it is the same state the ECS version used, so the first
# apply of this setup also deletes what the ECS version left (VPC, ECR, the old certificate).
terraform {
  backend "s3" {}
}
