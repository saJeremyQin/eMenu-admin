# define ECS task definition, including container image, port mappling, CPU/Memory
resource "aws_ecs_task_definition" "this" {
  family                   = "${var.service_name}-${var.environment}"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"

  execution_role_arn = aws_iam_role.ecs_task_execution_role.arn

  # No VITE_* env here: Vite bakes them into the JS at build time (docker build --build-arg in CI).
  container_definitions = jsonencode([
    {
      name  = "${var.service_name}-${var.environment}"
      image = var.container_image
      portMappings = [
        {
          containerPort = var.container_port
        }
      ],
      logConfiguration = {
        logDriver = "awslogs",
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs_task_logs.name
          awslogs-region        = "ap-southeast-2"
          awslogs-stream-prefix = "${var.repo_name}-${var.environment}"
        }
      }
    }
  ])
}

resource "aws_iam_role" "ecs_task_execution_role" {
  name = "${var.repo_name}-${var.environment}-task-execution-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17",
    Statement = [{
      Effect = "Allow",
      Principal = {
        Service = "ecs-tasks.amazonaws.com"
      },
      Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ecs_task_execution_policy" {
  role       = aws_iam_role.ecs_task_execution_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_cloudwatch_log_group" "ecs_task_logs" {
  name              = "ecs/${var.repo_name}-${var.environment}" # Must match your task definition
  retention_in_days = 7                                         # Or your desired retention
}