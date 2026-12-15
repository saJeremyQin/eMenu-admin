# CNAME record to add by hand in the dev account's emenu.au zone, so ACM can issue the certificate.
output "cert_validation_records" {
  description = "Add these CNAMEs in Route 53 (dev account, emenu.au zone), unless they are already there."
  value = [
    for o in aws_acm_certificate.admin_cloudfront.domain_validation_options : {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  ]
}

# Point admin.emenu.au at this (Route 53 alias A + AAAA records). It never changes
# unless the distribution is recreated.
output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.admin_site.domain_name
}

# GitHub prod Environment variables for the deploy job: S3_BUCKET and CLOUDFRONT_DISTRIBUTION_ID.
output "bucket_name" {
  value = aws_s3_bucket.admin_site.id
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.admin_site.id
}

output "admin_url" {
  value = "https://${var.domain_name}"
}
