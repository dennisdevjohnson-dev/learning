variable "region" {
  type    = string
  default = "us-east-1"
}

variable "name" {
  description = "Prefix for every resource name."
  type        = string
  default     = "lab"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,14}$", var.name))
    error_message = "name must be 2-15 lowercase letters, numbers or hyphens, starting with a letter."
  }
}

# Turn parts of the lab on and off. Each part is one module.
variable "enable_web" {
  description = "Stage 3: the EC2 website and its PostgreSQL database."
  type        = bool
  default     = true
}

variable "enable_ecs" {
  description = "Stage 4: an ECS cluster with one EC2 container instance and a web service."
  type        = bool
  default     = false
}

variable "enable_entra" {
  description = "Stage 5: the AWS side of Entra ID SAML sign-in. Needs entra-metadata.xml in this folder."
  type        = bool
  default     = false
}

variable "instance_type" {
  description = "Free-tier eligible: t3.micro (or t2.micro in Regions without t3)."
  type        = string
  default     = "t3.micro"
}
