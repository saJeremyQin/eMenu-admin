# Define ALB, Target Group and listener
resource "aws_alb" "this" {
  name               = "${var.repo_name}-${var.environment}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [var.alb_sg_id]
  subnets = [
    var.public_subnet_a_id,
    var.public_subnet_b_id
  ]
}

resource "aws_alb_target_group" "main-tg" {
  name        = "${var.repo_name}-${var.environment}-main-tg"
  port        = 80
  protocol    = "HTTP"
  vpc_id      = var.vpc_id
  target_type = "ip"
}

# Port 80: serves the app (dev, no certificate), or redirects to HTTPS (prod).
resource "aws_alb_listener" "this" {
  load_balancer_arn = aws_alb.this.arn
  port              = 80
  protocol          = "HTTP"

  dynamic "default_action" {
    for_each = var.enable_https ? [] : [1]
    content {
      type             = "forward"
      target_group_arn = aws_alb_target_group.main-tg.arn
    }
  }

  dynamic "default_action" {
    for_each = var.enable_https ? [1] : []
    content {
      type = "redirect"
      redirect {
        port        = "443"
        protocol    = "HTTPS"
        status_code = "HTTP_301"
      }
    }
  }
}

# Port 443: only with a certificate. The ALB security group already allows 443.
resource "aws_alb_listener" "https" {
  count = var.enable_https ? 1 : 0

  load_balancer_arn = aws_alb.this.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_alb_target_group.main-tg.arn
  }
}
