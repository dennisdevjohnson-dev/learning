# AWS Terraform lab: GitHub Actions to AWS

Everything from the Terraform pages on the learning site, for real: a pipeline in
GitHub that plans on a pull request and applies on merge, signing in to AWS with
OIDC (no access keys), remote state in S3 with a lock file, modules, an EC2 website
with a PostgreSQL database, ECS on EC2, and optional Entra ID sign-in to AWS.
Then tear it all down and build it again with one click.

The step-by-step guide with explanations is the **Lab** page in the Infrastructure as
Code section of the site. This file is the short version.

## What it costs

Built to stay inside the AWS Free Tier: t3.micro servers, a db.t4g.micro database,
no NAT gateway and no load balancer. New AWS accounts get $100 to $200 of credits
on the Free plan; older accounts have the 12-month free tier. Public IPv4 addresses,
a second server and the ECS host's 30 GB disk can add a few cents a day beyond that.
Tear down when you're done. A $5 budget alert is part of the bootstrap.

## Layout

```
bootstrap/            run once from AWS CloudShell: state bucket, GitHub OIDC role, budget
infra/                the stack GitHub Actions deploys
  main.tf             wires the modules together
  terraform.tfvars    turns stages on and off
  modules/network     VPC, 2 public + 2 private subnets, no NAT
  modules/database    RDS PostgreSQL + password in SSM Parameter Store
  modules/web         EC2 + Python website (app.py) reading the database
  modules/ecs         ECS cluster + EC2 container instance + nginx service
  modules/entra       IAM SAML provider + role for Entra ID sign-in
.github/workflows/
  deploy.yml          plan on PR, apply on merge to main, or run by hand
  destroy.yml         tear everything in infra/ down (type "destroy")
```

## Quick start

1. Make a new GitHub repo (for example `my-aws-lab`) and copy this folder into it,
   including `.github/` and `.gitignore`. Push to `main`.
2. Open **AWS CloudShell** in your account, then:
   ```bash
   git clone https://github.com/YOU/my-aws-lab && cd my-aws-lab/bootstrap
   cp terraform.tfvars.example terraform.tfvars   # set github_repo and alert_email
   terraform init && terraform apply
   ```
   (No Terraform in CloudShell? See the Lab page for the two-line install.)
3. Copy the three outputs into GitHub: **Settings > Secrets and variables > Actions >
   Variables**: `AWS_ROLE_ARN`, `TF_STATE_BUCKET`, `AWS_REGION`.
4. **Actions > deploy > Run workflow.** About 10 minutes later the job summary shows
   `website_url`.
5. Next stages are pull requests: set `enable_ecs = true` in `infra/terraform.tfvars`,
   open a PR, read the plan, merge. Then Entra (see the Lab page).

## Tear down and rebuild

- **Actions > destroy > Run workflow**, type `destroy`. Everything in `infra/` goes.
- **Actions > deploy > Run workflow** builds it all again from the code.
- To remove the lab completely, also run `terraform destroy` in `bootstrap/` from
  CloudShell. That deletes the state bucket, the GitHub role and the budget.
