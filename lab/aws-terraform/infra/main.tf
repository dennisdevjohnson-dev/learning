# The root module: it only wires modules together.
# Every stage is switched on in terraform.tfvars and shipped by a pull request.

module "network" {
  source = "./modules/network"
  name   = var.name
}

module "database" {
  source = "./modules/database"
  count  = var.enable_web ? 1 : 0

  name               = var.name
  vpc_id             = module.network.vpc_id
  private_subnet_ids = module.network.private_subnet_ids
}

module "web" {
  source = "./modules/web"
  count  = var.enable_web ? 1 : 0

  name             = var.name
  region           = var.region
  vpc_id           = module.network.vpc_id
  subnet_id        = module.network.public_subnet_ids[0]
  instance_type    = var.instance_type
  db_host          = module.database[0].address
  db_name          = module.database[0].db_name
  db_user          = module.database[0].username
  db_password_name = module.database[0].password_parameter_name
  db_password_arn  = module.database[0].password_parameter_arn
}

# The database only accepts connections from the web server's security group.
resource "aws_vpc_security_group_ingress_rule" "db_from_web" {
  count                        = var.enable_web ? 1 : 0
  security_group_id            = module.database[0].security_group_id
  referenced_security_group_id = module.web[0].security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "PostgreSQL from the web server"
}

module "ecs" {
  source = "./modules/ecs"
  count  = var.enable_ecs ? 1 : 0

  name          = var.name
  vpc_id        = module.network.vpc_id
  subnet_id     = module.network.public_subnet_ids[1]
  instance_type = var.instance_type
}

module "entra" {
  source = "./modules/entra"
  count  = var.enable_entra ? 1 : 0

  name          = var.name
  metadata_file = "${path.root}/entra-metadata.xml"
}
