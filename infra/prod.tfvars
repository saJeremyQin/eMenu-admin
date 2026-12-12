environment        = "prod"
region             = "ap-southeast-2"
app_name           = "emenu"
repo_name          = "emenu-admin"
ecs_container_port = 80
state_bucket       = "emenu-tfstate-prod-471112659065"
vpc_cidr           = "10.0.0.0/16"
account_id         = "471112659065"
domain_name        = "admin.emenu.au"
initial_image_tag  = "76749c1f1c" # TODO first prod deploy: replace with the tag the pipeline pushes to the prod ECR, before the full apply
public_subnets = [
  {
    name              = "public-a"
    cidr_block        = "10.0.1.0/24"
    availability_zone = "ap-southeast-2a"
  },
  {
    name              = "public-b"
    cidr_block        = "10.0.2.0/24"
    availability_zone = "ap-southeast-2b"
  }
]