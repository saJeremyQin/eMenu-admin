# HTTPS certificate for admin.emenu.au.
# It must be in us-east-1 because CloudFront only uses certificates from there.
# (The ECS version used a certificate in ap-southeast-2 for the load balancer; the first
# apply of this setup deletes it.)

resource "aws_acm_certificate" "admin_cloudfront" {
  provider = aws.us_east_1

  domain_name       = var.domain_name
  validation_method = "DNS"

  # When the certificate has to be replaced, create the new one before deleting
  # the old one, so CloudFront always has a valid certificate.
  lifecycle {
    create_before_destroy = true
  }
}

# Waits until ACM has checked the validation record and issued the certificate.
#
# The emenu.au zone is in the dev account, so Terraform can't create the record.
# Add it by hand (see the cert_validation_records output), and this resource finishes
# once ACM sees it. ACM usually asks for the same CNAME as the old certificate for this
# name, which is already in the zone. Keep the record: it also renews the certificate.
resource "aws_acm_certificate_validation" "admin_cloudfront" {
  provider = aws.us_east_1

  certificate_arn = aws_acm_certificate.admin_cloudfront.arn

  validation_record_fqdns = [
    for o in aws_acm_certificate.admin_cloudfront.domain_validation_options : o.resource_record_name
  ]
}
