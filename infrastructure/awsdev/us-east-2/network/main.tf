# ------------------------------------------------------------------------------
# Dev network (us-east-2): VPC via shared module
# ------------------------------------------------------------------------------

module "vpc" {
  source = "../../../modules/aws/vpc"

  aws_region             = var.aws_region
  project_name           = var.project_name
  environment            = var.environment
  vpc_cidr               = var.vpc_cidr
  availability_zones     = var.availability_zones
  public_subnet_cidrs   = var.public_subnet_cidrs
  private_subnet_cidrs  = var.private_subnet_cidrs
  enable_nat_gateway    = var.enable_nat_gateway
  single_nat_gateway    = var.single_nat_gateway
}
