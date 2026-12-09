variable "region" {
  description = "AWS Region for the lab."
  type        = string
  default     = "us-east-1"
}

variable "github_repo" {
  description = "Your lab repository as OWNER/REPO. Only this repo's workflows can assume the deploy role."
  type        = string
  validation {
    condition     = can(regex("^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$", var.github_repo))
    error_message = "github_repo must look like OWNER/REPO."
  }
}

variable "alert_email" {
  description = "Email for the budget alert."
  type        = string
}

variable "monthly_budget_usd" {
  description = "Send an alert when actual or forecast spend passes this many US dollars in a month."
  type        = number
  default     = 5
}
