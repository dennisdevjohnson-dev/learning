# PostgreSQL on RDS, free-tier sized: db.t4g.micro, 20 GB gp2, single AZ.
#
# The password: Terraform generates it and stores it in SSM Parameter Store
# (standard parameters are free). The web server reads it from there at boot.
# It is ALSO in the Terraform state, in plain text. That is why the state
# bucket is encrypted and private. In production you would rather set
# manage_master_user_password = true and let RDS keep it in Secrets Manager
# (about $0.40 a month), so Terraform never sees it.

variable "name" { type = string }
variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = list(string) }

resource "random_password" "db" {
  length  = 24
  special = false
}

resource "aws_ssm_parameter" "db_password" {
  name  = "/${var.name}/db/password"
  type  = "SecureString"
  value = random_password.db.result
}

resource "aws_db_subnet_group" "this" {
  name       = "${var.name}-db"
  subnet_ids = var.private_subnet_ids
}

# Rules are added by the root module (only the web server gets in).
resource "aws_security_group" "db" {
  name        = "${var.name}-db"
  description = "PostgreSQL for the lab website"
  vpc_id      = var.vpc_id
}

resource "aws_db_instance" "this" {
  identifier     = "${var.name}-db"
  engine         = "postgres"
  engine_version = "16"
  instance_class = "db.t4g.micro"

  allocated_storage = 20
  storage_type      = "gp2"
  storage_encrypted = true

  db_name  = "app"
  username = "app_admin"
  password = random_password.db.result

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  # Lab settings: fast to create, nothing left behind on destroy.
  backup_retention_period = 0
  skip_final_snapshot     = true
  deletion_protection     = false
  apply_immediately       = true
}

output "address" { value = aws_db_instance.this.address }
output "db_name" { value = aws_db_instance.this.db_name }
output "username" { value = aws_db_instance.this.username }
output "security_group_id" { value = aws_security_group.db.id }
output "password_parameter_name" { value = aws_ssm_parameter.db_password.name }
output "password_parameter_arn" { value = aws_ssm_parameter.db_password.arn }
