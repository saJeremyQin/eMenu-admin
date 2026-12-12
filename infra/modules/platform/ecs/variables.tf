
variable "alb_sg_id" {
  description = "The ID of security group for the ALB"
}

variable "fargate_sg_id" {
  description = "The ID of security group for the farget service"
}

variable "public_subnet_a_id" {
  description = "Subnet A ID"
}

variable "public_subnet_b_id" {
  description = "Subnet B ID"
}

variable "vpc_id" {
  description = "VPC ID for the ECS service"
}

variable "service_name" {

}

variable "container_image" {

}

variable "container_port" {

}

variable "environment" {

}

variable "app_name" {

}

variable "repo_name" {

}

variable "enable_https" {
  description = "true: port 443 serves the app with certificate_arn, port 80 redirects to it. false: port 80 serves the app."
  type        = bool
  default     = false
}

variable "certificate_arn" {
  description = "ACM certificate (same region as the ALB) for the 443 listener. Used only when enable_https is true."
  type        = string
  default     = null
}
