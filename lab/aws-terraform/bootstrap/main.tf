data "aws_caller_identity" "me" {}

locals {
  account_id = data.aws_caller_identity.me.account_id
}

# ---------------------------------------------------------------------------
# 1. The S3 bucket that holds the main stack's Terraform state.
#    Versioned (roll back a bad state file), encrypted, never public.
#    Locking uses an S3 lock file (use_lockfile = true), so no DynamoDB table.
# ---------------------------------------------------------------------------
resource "aws_s3_bucket" "state" {
  bucket        = "tf-state-${local.account_id}-${var.region}"
  force_destroy = true # lab only: lets terraform destroy empty it
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Keep 30 days of old state versions, then clean up.
resource "aws_s3_bucket_lifecycle_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    id     = "expire-old-state-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

# ---------------------------------------------------------------------------
# 2. GitHub Actions signs in to AWS with OIDC: no stored access keys.
#    The workflow gets a short-lived JWT from GitHub, and STS swaps it for
#    temporary credentials with AssumeRoleWithWebIdentity.
# ---------------------------------------------------------------------------
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Only runs on main, and pull requests, in your repo.
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:${var.github_repo}:ref:refs/heads/main",
        "repo:${var.github_repo}:pull_request",
      ]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name                 = "lab-github-deploy"
  assume_role_policy   = data.aws_iam_policy_document.github_trust.json
  max_session_duration = 3600
}

# PowerUserAccess: everything except IAM and Organizations.
resource "aws_iam_role_policy_attachment" "deploy_poweruser" {
  role       = aws_iam_role.deploy.name
  policy_arn = "arn:aws:iam::aws:policy/PowerUserAccess"
}

# The lab also creates a few IAM roles of its own. Allow that only for names
# that start with "lab-", so the pipeline can't touch any other role.
data "aws_iam_policy_document" "deploy_iam" {
  statement {
    sid = "LabRolesAndProfiles"
    actions = [
      "iam:CreateRole", "iam:DeleteRole", "iam:GetRole", "iam:UpdateRole", "iam:TagRole", "iam:UntagRole",
      "iam:UpdateAssumeRolePolicy", "iam:PassRole",
      "iam:AttachRolePolicy", "iam:DetachRolePolicy", "iam:ListAttachedRolePolicies",
      "iam:PutRolePolicy", "iam:GetRolePolicy", "iam:DeleteRolePolicy", "iam:ListRolePolicies",
      "iam:ListInstanceProfilesForRole",
      "iam:CreateInstanceProfile", "iam:DeleteInstanceProfile", "iam:GetInstanceProfile",
      "iam:AddRoleToInstanceProfile", "iam:RemoveRoleFromInstanceProfile", "iam:TagInstanceProfile",
    ]
    resources = [
      "arn:aws:iam::${local.account_id}:role/lab-*",
      "arn:aws:iam::${local.account_id}:instance-profile/lab-*",
    ]
  }
  statement {
    sid = "LabSamlProvider"
    actions = [
      "iam:CreateSAMLProvider", "iam:DeleteSAMLProvider", "iam:GetSAMLProvider",
      "iam:UpdateSAMLProvider", "iam:TagSAMLProvider", "iam:UntagSAMLProvider",
    ]
    resources = ["arn:aws:iam::${local.account_id}:saml-provider/lab-*"]
  }
}

resource "aws_iam_role_policy" "deploy_iam" {
  name   = "lab-iam"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy_iam.json
}

# ---------------------------------------------------------------------------
# 3. A budget alarm, so a forgotten lab can't quietly run up a bill.
#    The first two budgets in an account are free.
# ---------------------------------------------------------------------------
resource "aws_budgets_budget" "lab" {
  name         = "lab-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
