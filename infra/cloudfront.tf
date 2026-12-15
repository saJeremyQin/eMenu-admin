# CloudFront serves the admin over HTTPS from edge locations, reading files from the private S3 bucket.

# AWS-managed policies, looked up by name instead of hard-coding their IDs.
data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized" # cache by path only; no cookies, headers or query strings
}

data "aws_cloudfront_response_headers_policy" "security_headers" {
  name = "Managed-SecurityHeadersPolicy" # HSTS, X-Frame-Options, X-Content-Type-Options, ...
}

# Origin Access Control: CloudFront signs its requests to S3, and the bucket policy
# in s3.tf only accepts signed requests from this distribution.
resource "aws_cloudfront_origin_access_control" "admin_site" {
  name                              = "emenu-admin-oac"
  description                       = "Let the emenu-admin distribution read the private S3 bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Sends every app route to index.html (see cf-function.js).
resource "aws_cloudfront_function" "admin_spa_routes" {
  name    = "emenu-admin-viewer-request"
  runtime = "cloudfront-js-2.0"
  comment = "SPA routes -> /index.html"
  code    = file("${path.module}/cf-function.js")
  publish = true
}

resource "aws_cloudfront_distribution" "admin_site" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  comment             = "emenu-admin web console"
  aliases             = [var.domain_name]
  default_root_object = "index.html"

  # The cheaper price classes leave out Australian edge locations; our users are mostly in Australia.
  price_class = "PriceClass_All"

  origin {
    origin_id                = "emenu-admin-s3"
    domain_name              = aws_s3_bucket.admin_site.bucket_regional_domain_name # the bucket, not a website endpoint
    origin_access_control_id = aws_cloudfront_origin_access_control.admin_site.id
  }

  default_cache_behavior {
    target_origin_id       = "emenu-admin-s3"
    allowed_methods        = ["GET", "HEAD"] # this domain only serves files; API calls go to other domains (AppSync, Cognito)
    cached_methods         = ["GET", "HEAD"]
    viewer_protocol_policy = "redirect-to-https"
    compress               = true

    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security_headers.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.admin_spa_routes.arn
    }
  }

  # No custom error pages: app routes never reach S3 as missing files (the function maps them
  # to index.html), so a 403/404 here really is a missing file, and should stay an error.

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    # The ARN from the validation resource, so CloudFront is only created once the certificate is issued.
    acm_certificate_arn      = aws_acm_certificate_validation.admin_cloudfront.certificate_arn
    ssl_support_method       = "sni-only"     # free; dedicated IPs cost US$600/month
    minimum_protocol_version = "TLSv1.2_2021" # no old TLS versions
  }
}
