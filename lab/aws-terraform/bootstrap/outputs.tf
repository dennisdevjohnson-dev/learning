# Copy these three into your GitHub repo: Settings > Secrets and variables >
# Actions > Variables. They are not secrets: the role only trusts your repo.
output "AWS_ROLE_ARN" {
  value = aws_iam_role.deploy.arn
}

output "TF_STATE_BUCKET" {
  value = aws_s3_bucket.state.bucket
}

output "AWS_REGION" {
  value = var.region
}
