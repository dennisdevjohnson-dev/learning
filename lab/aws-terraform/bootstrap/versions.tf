terraform {
  required_version = ">= 1.11"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
  # Bootstrap keeps local state on purpose: it creates the bucket that the
  # main stack keeps its state in. Run it from AWS CloudShell, where the
  # home folder (and this state file) persists between sessions.
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "aws-terraform-lab", ManagedBy = "terraform-bootstrap" }
  }
}
