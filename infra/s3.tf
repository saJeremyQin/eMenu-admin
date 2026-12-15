# Private bucket holding the built site (the dist/ folder from `npm run build`).
# Visitors never reach it directly: only the CloudFront distribution can read it.

resource "aws_s3_bucket" "admin_site" {
  bucket = var.bucket_name
}

# All four "Block Public Access" settings, so the bucket can never be made public by mistake.
# (No "static website hosting" either: that needs a public bucket; CloudFront with OAC replaces it.)
resource "aws_s3_bucket_public_access_block" "admin_site" {
  bucket = aws_s3_bucket.admin_site.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Who may read the bucket: the CloudFront service, and only for requests from our own
# distribution (checked by its ARN). CloudFront signs them through the Origin Access Control.
data "aws_iam_policy_document" "admin_site" {
  statement {
    sid       = "AllowCloudFrontRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.admin_site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.admin_site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "admin_site" {
  bucket = aws_s3_bucket.admin_site.id
  policy = data.aws_iam_policy_document.admin_site.json

  # Apply the public access block first; otherwise the two can conflict while being created.
  depends_on = [aws_s3_bucket_public_access_block.admin_site]
}
