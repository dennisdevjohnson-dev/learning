# The AWS side of "sign in to AWS with Entra ID" (SAML 2.0).
#
# Entra ID is the identity provider. AWS stores its federation metadata as an
# IAM SAML provider, and a role trusts that provider. The Entra enterprise app
# sends the assertion with a Role attribute naming "role ARN,provider ARN".
# See the Authentication > SAML and Entra ID -> AWS pages on the learning site.

variable "name" { type = string }
variable "metadata_file" { type = string }

resource "aws_iam_saml_provider" "entra" {
  name                   = "${var.name}-entra"
  saml_metadata_document = file(var.metadata_file)
}

data "aws_iam_policy_document" "saml_trust" {
  statement {
    actions = ["sts:AssumeRoleWithSAML"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_saml_provider.entra.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "SAML:aud"
      values   = ["https://signin.aws.amazon.com/saml"]
    }
  }
}

resource "aws_iam_role" "readonly" {
  name                 = "${var.name}-entra-readonly"
  assume_role_policy   = data.aws_iam_policy_document.saml_trust.json
  max_session_duration = 3600
}

resource "aws_iam_role_policy_attachment" "readonly" {
  role       = aws_iam_role.readonly.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

output "role_value" {
  description = "The app role value in Entra: role ARN, comma, provider ARN."
  value       = "${aws_iam_role.readonly.arn},${aws_iam_saml_provider.entra.arn}"
}
