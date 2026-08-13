# ------------------------------------------------------------------------------
# GitHub OIDC provider (use existing) + IAM role for GitHub Actions (Deploy: ECR push + SSM SendCommand)
# No long-lived AWS keys; workflow uses role-to-assume.
# Only one OIDC provider per URL per account; if it already exists we reference it.
# ------------------------------------------------------------------------------

data "aws_caller_identity" "current" {}

# Use existing GitHub OIDC provider (already exists in account); do not create a new one.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "github_trust" {
  statement {
    effect = "Allow"
    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }
    actions = ["sts:AssumeRoleWithWebIdentity"]
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for b in var.allowed_branches : "repo:${var.github_org}/${var.github_repo}:ref:${b}"]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name               = "salesnest-github-deploy"
  assume_role_policy = data.aws_iam_policy_document.github_trust.json
}

locals {
  account_id     = data.aws_caller_identity.current.account_id
  ecr_arn_prefix = "arn:aws:ecr:${var.aws_region}:${local.account_id}:repository"
}

data "aws_iam_policy_document" "deploy" {
  statement {
    sid    = "ECRAuth"
    effect = "Allow"
    actions = [
      "ecr:GetAuthorizationToken"
    ]
    resources = ["*"]
  }
  statement {
    sid    = "ECRPush"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchGetImage",
      "ecr:PutImage",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload"
    ]
    resources = [
      "${local.ecr_arn_prefix}/${var.ecr_backend_repo_name}",
      "${local.ecr_arn_prefix}/${var.ecr_frontend_repo_name}",
      "${local.ecr_arn_prefix}/${var.ecr_voice_agent_repo_name}"
    ]
  }
  statement {
    sid    = "SSMSendCommand"
    effect = "Allow"
    actions = [
      "ssm:SendCommand"
    ]
    resources = [
      "arn:aws:ec2:${var.aws_region}:${local.account_id}:instance/*",
      "arn:aws:ssm:${var.aws_region}::document/AWS-RunShellScript"
    ]
  }
  statement {
    sid    = "SSMGetCommand"
    effect = "Allow"
    actions = [
      "ssm:GetCommandInvocation",
      "ssm:ListCommandInvocations",
      "ssm:DescribeInstanceInformation"
    ]
    resources = ["*"]
  }
  statement {
    sid    = "EC2Describe"
    effect = "Allow"
    actions = [
      "ec2:DescribeInstances",
      "ec2:DescribeTags"
    ]
    resources = ["*"]
  }
  # Needed so deploy-course-video-worker can resolve the ASG by name
  # (tag:aws:autoscaling:groupName targeting) without a hardcoded instance id.
  statement {
    sid    = "AutoScalingDescribe"
    effect = "Allow"
    actions = [
      "autoscaling:DescribeAutoScalingGroups",
      "autoscaling:DescribeAutoScalingInstances"
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "deploy"
  role   = aws_iam_role.github_deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}
