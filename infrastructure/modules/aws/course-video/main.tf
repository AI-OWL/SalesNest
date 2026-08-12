# ------------------------------------------------------------------------------
# Course video media pipeline — S3 (private) + CloudFront (OAC, signed URLs)
# + SQS (+ DLQ) for render workers
# ------------------------------------------------------------------------------

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  name_prefix = "${var.project_name}-${var.environment}-course-video"
  account_id  = data.aws_caller_identity.current.account_id
  region      = var.aws_region != "" ? var.aws_region : data.aws_region.current.name
  bucket_name = var.bucket_name != "" ? var.bucket_name : "${local.name_prefix}-${local.account_id}"
}

# --- S3: private course MP4 storage ------------------------------------------------

resource "aws_s3_bucket" "media" {
  bucket = local.bucket_name

  tags = {
    Name        = local.bucket_name
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }
}

resource "aws_s3_bucket_versioning" "media" {
  bucket = aws_s3_bucket.media.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "media" {
  bucket = aws_s3_bucket.media.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "media" {
  bucket                  = aws_s3_bucket.media.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_cors_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["GET", "HEAD"]
    allowed_origins = [
      "https://salesnest.org",
      "https://www.salesnest.org",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ]
    expose_headers  = ["Accept-Ranges", "Content-Length", "Content-Range", "Content-Type", "ETag"]
    max_age_seconds = 3600
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  rule {
    id     = "expire-incomplete-uploads"
    status = "Enabled"
    filter { prefix = "" }
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  rule {
    id     = "transition-old-versions"
    status = "Enabled"
    filter { prefix = "course-video/" }
    noncurrent_version_transition {
      noncurrent_days = 30
      storage_class   = "STANDARD_IA"
    }
  }
}

# --- CloudFront signing key (private content) ------------------------------------

resource "tls_private_key" "cloudfront" {
  algorithm = "RSA"
  rsa_bits  = 2048
}

resource "aws_cloudfront_public_key" "media" {
  name        = "${local.name_prefix}-pk"
  encoded_key = tls_private_key.cloudfront.public_key_pem
  comment     = "Course video signed URL public key"
}

resource "aws_cloudfront_key_group" "media" {
  name  = "${local.name_prefix}-kg"
  items = [aws_cloudfront_public_key.media.id]
}

resource "aws_secretsmanager_secret" "cf_private_key" {
  name                    = "${local.name_prefix}/cloudfront-signing-key"
  description             = "RSA private key PEM for CloudFront signed URLs (course video)"
  recovery_window_in_days = var.secret_recovery_window_days

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }
}

resource "aws_secretsmanager_secret_version" "cf_private_key" {
  secret_id = aws_secretsmanager_secret.cf_private_key.id
  secret_string = jsonencode({
    key_pair_id = aws_cloudfront_public_key.media.id
    private_key = tls_private_key.cloudfront.private_key_pem
  })
}

# --- CloudFront distribution (OAC → private S3) ----------------------------------

resource "aws_cloudfront_origin_access_control" "media" {
  name                              = "${local.name_prefix}-oac"
  description                       = "OAC for course video S3 origin"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "media" {
  enabled             = true
  is_ipv6_enabled     = true
  comment             = "${local.name_prefix} course videos"
  price_class         = var.cloudfront_price_class
  default_root_object = ""

  origin {
    domain_name              = aws_s3_bucket.media.bucket_regional_domain_name
    origin_id                = "course-video-s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.media.id
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "course-video-s3"
    viewer_protocol_policy = "redirect-to-https"
    compress               = true

    trusted_key_groups = [aws_cloudfront_key_group.media.id]

    # CachingOptimized managed policy (no cookies/query string)
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = {
    Name        = local.name_prefix
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }
}

data "aws_iam_policy_document" "media_bucket" {
  statement {
    sid    = "AllowCloudFrontRead"
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.media.arn}/*"]
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.media.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "media" {
  bucket = aws_s3_bucket.media.id
  policy = data.aws_iam_policy_document.media_bucket.json
}

# --- SQS: render job queue + DLQ -------------------------------------------------

resource "aws_sqs_queue" "dlq" {
  name                      = "${local.name_prefix}-dlq"
  message_retention_seconds = 1209600 # 14 days

  tags = {
    Name        = "${local.name_prefix}-dlq"
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }
}

resource "aws_sqs_queue" "jobs" {
  name                       = "${local.name_prefix}-jobs"
  visibility_timeout_seconds = var.sqs_visibility_timeout_seconds
  receive_wait_time_seconds  = 20
  message_retention_seconds  = 345600 # 4 days
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = var.sqs_max_receive_count
  })

  tags = {
    Name        = "${local.name_prefix}-jobs"
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }
}

# --- IAM policy documents (attached by the stack to API / worker roles) ----------

data "aws_iam_policy_document" "api" {
  statement {
    sid       = "SqsSend"
    effect    = "Allow"
    actions   = ["sqs:SendMessage", "sqs:GetQueueAttributes", "sqs:GetQueueUrl"]
    resources = [aws_sqs_queue.jobs.arn]
  }

  statement {
    sid    = "S3WriteRead"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:HeadObject",
      "s3:DeleteObject",
      "s3:AbortMultipartUpload",
      "s3:ListBucket",
    ]
    resources = [
      aws_s3_bucket.media.arn,
      "${aws_s3_bucket.media.arn}/*",
    ]
  }

  statement {
    sid       = "S3BucketCors"
    effect    = "Allow"
    actions   = ["s3:PutBucketCors", "s3:GetBucketCors"]
    resources = [aws_s3_bucket.media.arn]
  }

  statement {
    sid       = "ReadCfSigningSecret"
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue", "secretsmanager:DescribeSecret"]
    resources = [aws_secretsmanager_secret.cf_private_key.arn]
  }
}

data "aws_iam_policy_document" "worker" {
  statement {
    sid    = "SqsConsume"
    effect = "Allow"
    actions = [
      "sqs:ReceiveMessage",
      "sqs:DeleteMessage",
      "sqs:GetQueueAttributes",
      "sqs:GetQueueUrl",
      "sqs:ChangeMessageVisibility",
    ]
    resources = [aws_sqs_queue.jobs.arn]
  }

  statement {
    sid    = "S3WriteRead"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:HeadObject",
      "s3:DeleteObject",
      "s3:AbortMultipartUpload",
      "s3:ListBucket",
    ]
    resources = [
      aws_s3_bucket.media.arn,
      "${aws_s3_bucket.media.arn}/*",
    ]
  }

  statement {
    sid       = "ReadCfSigningSecret"
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue", "secretsmanager:DescribeSecret"]
    resources = [aws_secretsmanager_secret.cf_private_key.arn]
  }
}

resource "aws_iam_policy" "api" {
  name_prefix = "${local.name_prefix}-api-"
  description = "Course video: SQS send + S3 + CloudFront signing secret"
  policy      = data.aws_iam_policy_document.api.json
}

resource "aws_iam_policy" "worker" {
  name_prefix = "${local.name_prefix}-worker-"
  description = "Course video: SQS consume + S3 + CloudFront signing secret"
  policy      = data.aws_iam_policy_document.worker.json
}
