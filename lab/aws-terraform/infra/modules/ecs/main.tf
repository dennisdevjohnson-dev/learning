# ECS on EC2: a cluster, one t3.micro container instance that joins it, and a
# service that keeps one nginx task running. No load balancer (it would cost
# money by the hour): the task maps container port 80 to host port 8080.

variable "name" { type = string }
variable "vpc_id" { type = string }
variable "subnet_id" { type = string }
variable "instance_type" { type = string }

data "aws_region" "current" {}

# The ECS-optimized Amazon Linux 2023 AMI: Docker and the ECS agent are preinstalled.
data "aws_ssm_parameter" "ecs_ami" {
  name = "/aws/service/ecs/optimized-ami/amazon-linux-2023/recommended/image_id"
}

resource "aws_ecs_cluster" "this" {
  name = "${var.name}-cluster"
}

resource "aws_security_group" "ecs" {
  name        = "${var.name}-ecs"
  description = "Lab ECS container instance"
  vpc_id      = var.vpc_id
}

resource "aws_vpc_security_group_ingress_rule" "app" {
  security_group_id = aws_security_group.ecs.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 8080
  to_port           = 8080
  description       = "The nginx task"
}

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.ecs.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
  description       = "ECS agent, image pulls, SSM"
}

data "aws_iam_policy_document" "ec2_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

# The container instance's role lets the ECS agent register and pull images.
resource "aws_iam_role" "instance" {
  name               = "${var.name}-ecs-instance"
  assume_role_policy = data.aws_iam_policy_document.ec2_trust.json
}

resource "aws_iam_role_policy_attachment" "ecs" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonEC2ContainerServiceforEC2Role"
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "instance" {
  name = "${var.name}-ecs-instance"
  role = aws_iam_role.instance.name
}

resource "aws_instance" "container_host" {
  ami                    = data.aws_ssm_parameter.ecs_ami.value
  instance_type          = var.instance_type
  subnet_id              = var.subnet_id
  vpc_security_group_ids = [aws_security_group.ecs.id]
  iam_instance_profile   = aws_iam_instance_profile.instance.name

  # Tell the ECS agent which cluster to join.
  user_data                   = "#!/bin/bash\necho ECS_CLUSTER=${aws_ecs_cluster.this.name} >> /etc/ecs/ecs.config\n"
  user_data_replace_on_change = true

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 30 # the ECS-optimized AMI needs a 30 GB root volume (free tier covers 30 GB)
    encrypted   = true
  }

  tags = { Name = "${var.name}-ecs-host" }

  lifecycle {
    ignore_changes = [ami]
  }
}

resource "aws_cloudwatch_log_group" "web" {
  name              = "/ecs/${var.name}-web"
  retention_in_days = 1
}

resource "aws_ecs_task_definition" "web" {
  family                   = "${var.name}-web"
  requires_compatibilities = ["EC2"]
  network_mode             = "bridge"

  container_definitions = jsonencode([{
    name      = "web"
    image     = "public.ecr.aws/nginx/nginx:stable-alpine"
    essential = true
    memory    = 128
    portMappings = [{
      containerPort = 80
      hostPort      = 8080
      protocol      = "tcp"
    }]
    # Write our own home page, then start nginx in the foreground.
    entryPoint = ["sh", "-c"]
    command    = ["echo '<h1>Hello from ECS</h1><p>An nginx container, placed on an EC2 container instance by an ECS service.</p>' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.web.name
        awslogs-region        = data.aws_region.current.region
        awslogs-stream-prefix = "web"
      }
    }
  }])
}

resource "aws_ecs_service" "web" {
  name            = "web"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.web.arn
  desired_count   = 1
  launch_type     = "EC2"

  # With a fixed host port, the old task must stop before a new one can start.
  deployment_minimum_healthy_percent = 0
  deployment_maximum_percent         = 100

  # Create the host first, and on destroy remove the service before the host.
  depends_on = [aws_instance.container_host]
}

output "url" { value = "http://${aws_instance.container_host.public_ip}:8080" }
output "cluster_name" { value = aws_ecs_cluster.this.name }
