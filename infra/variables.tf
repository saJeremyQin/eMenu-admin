variable "account_id" {
  description = "AWS account the admin site lives in. Terraform refuses to run against any other account (allowed_account_ids)."
  type        = string
}

variable "domain_name" {
  description = "Domain the admin site is served from (admin.emenu.au)."
  type        = string
}

variable "bucket_name" {
  description = "Private S3 bucket holding the built site. Bucket names are global, so it includes the account ID."
  type        = string
}
