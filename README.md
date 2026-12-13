# eMenu Admin

The web console for **eMenu**, a table-ordering system for restaurants. Restaurant owners use it to set up their restaurant, manage the menu with photos, and invite their waiters. Waiters then take orders at the table in the [mobile app](https://github.com/saJeremyQin/eMenuApp).

It's a React single-page app that talks to the [eMenu backend](https://github.com/saJeremyQin/eMenu-backend) (AWS AppSync GraphQL, Cognito, S3). In production it's served from `admin.emenu.au` by nginx on Amazon ECS Fargate, behind an Application Load Balancer with HTTPS.

## Features

- **Sign-up and sign-in** with Amazon Cognito (email verification codes are sent from `noreply@emenu.au`).
- **Restaurant profile:** name, address, phone and logo.
- **Menu:** dish types and dishes with price, description and photo; enable or disable items without deleting them; filter dishes by type.
- **Image upload:** a picked image uploads straight away, directly to S3 through a presigned URL, and is resized on the server. Save waits until the upload finishes; WebP is converted to JPEG in the browser first.
- **Waiters:** the owner invites a waiter by email; the waiter opens the link and sets a password on the `/waiter-register` page.
- **Roles:** owners (`boss`) can change everything; waiters can view the menu but not edit it. Navigation, pages and buttons follow the user's role.
- **Subscription plan:** Free and Pro plans (Stripe billing is in progress).

## Tech stack

| Area | Choice |
|---|---|
| UI | React 18, React Router 7, Sass modules |
| State | Redux Toolkit (async thunks for every API call) |
| Auth and API | AWS Amplify v6 (Cognito sign-in, GraphQL client for AppSync) |
| Build | Vite 7 |
| Tests | Vitest and Testing Library (unit and integration), Playwright (end-to-end) |
| Container | Multi-stage Docker build: Node.js 24 builds, nginx serves the static files |
| Hosting | Amazon ECS Fargate behind an Application Load Balancer; HTTPS with an ACM certificate |
| Infrastructure as code | Terraform (AWS provider 6.x), remote state in S3 |
| CI/CD | GitHub Actions with OIDC (no stored AWS keys) |

## Architecture

```
 Browser ──HTTPS──▶ Application Load Balancer ──HTTP──▶ ECS Fargate task
                     ├─ :443 TLS (ACM certificate)        nginx serving the Vite build
                     └─ :80  301 redirect to HTTPS        (SPA fallback to index.html)

 The app in the browser then calls:
   • Cognito            sign-in, tokens
   • AppSync GraphQL    restaurant, menu, waiters
   • Presigned-URL Lambda + S3   image uploads
```

- **Settings are baked in at build time:** Vite inlines the `VITE_*` values into the JavaScript. CI passes each environment's values to `docker build` as build arguments, so one Dockerfile builds both dev and prod images.
- **TLS ends at the load balancer:** the ALB holds the certificate and forwards plain HTTP to the container inside the VPC. The container's security group only accepts traffic from the ALB.
- **A crashed container is replaced:** nginx runs in the foreground, so if it stops, the task stops and ECS starts a new one.

## Project structure

```
src/
  pages/            One folder per screen: dishes, dish types, waiters, restaurant, sign-up for waiters
  components/       Shared UI: layouts, navigation, route guards, ImageUploader, table rows
  store/            Redux slices (user, restaurant, dish types, dishes) and the store
  lib/permissions.js  What each role may see and do
  config/           Backend endpoints and bucket names, read from VITE_* variables
  tests/            Integration tests, Playwright end-to-end tests and test setup
infra/
  modules/core/     VPC, public subnets, security groups, ECR repository
  modules/platform/ ECS cluster, service and task definition; ALB, listeners and target group
Dockerfile          Node.js build stage + nginx runtime stage
nginx.conf          Static file serving with an SPA fallback
```

## Local development

Requires Node.js 24 (Node.js 20 or later works) and a deployed eMenu backend.

```bash
npm install
cp .env.example .env.local     # fill in the backend's Terraform outputs (see below)
npm run dev                    # http://localhost:5173
```

`.env.example` lists the 7 `VITE_*` variables and which backend output each one comes from: the Cognito user pool and web client IDs, the AppSync endpoint and API key, the presigned-URL function URL and the two bucket names. `*.local` files are ignored by git.

```bash
npm run lint             # ESLint
npm run test:run         # unit and integration tests (Vitest)
npm run test:coverage    # the same, with a coverage report (what CI runs)
npm run test:e2e         # Playwright end-to-end tests
npm run build            # production build to dist/
```

## Infrastructure

[`infra/`](infra/) has two Terraform modules, applied by hand per environment. The infrastructure rarely changes, so only the application is deployed from CI.

| Module | Resources |
|---|---|
| `core` | VPC with 2 public subnets, security groups for the ALB and the tasks, ECR repository |
| `platform` | ALB, target group, listeners (HTTPS with a redirect from HTTP when a domain is set), ECS cluster, service and task definition, CloudWatch logs |

The ACM certificate is in the root module, outside `platform`, so the costly part (ALB and Fargate) can be destroyed between releases and recreated without losing the certificate:

```bash
cd infra
terraform init -backend-config=backend-prod.hcl
terraform apply -var-file=prod.tfvars                              # everything
terraform destroy -target=module.platform_infra -var-file=prod.tfvars   # turn the service off
```

`allowed_account_ids` stops Terraform from running against the wrong AWS account. In dev, `domain_name` is unset, so there's no certificate and the ALB serves plain HTTP.

## Deployment

[`docker-deploy.yml`](.github/workflows/docker-deploy.yml):

| Event | What runs |
|---|---|
| Pull request into `dev` or `master` | Tests with coverage. No AWS access |
| Push to `dev` | Tests, then build the image with dev settings, push it to the dev ECR repository and deploy it to dev ECS |
| Push to `master` | Tests, then approval in the `prod` GitHub Environment, then the same build and deploy for prod |

- **No stored AWS keys:** the deploy job assumes an IAM role through GitHub's OIDC provider. Each role trusts only this repository's matching GitHub Environment.
- **Rolling deploy:** the job registers a new task definition revision with the new image and waits until the ECS service is stable.
- **Service switched off?** If the ECS service doesn't exist (turned off to save cost), the job still pushes the image and skips the deploy. The image tag is the first 10 characters of the commit SHA.

## Related projects

- **[eMenu Web](https://github.com/saJeremyQin/emenu-web):** the landing site at [emenu.au](https://emenu.au)
- **eMenu Admin** (this repository)
- **[eMenu Backend](https://github.com/saJeremyQin/eMenu-backend):** the GraphQL API, on AWS with MongoDB Atlas
- **[eMenu App](https://github.com/saJeremyQin/eMenuApp):** the React Native app waiters use at the table

## Branching

`feature/*` → `dev` → `master`. Every change is merged through a pull request; `dev` deploys to the dev account and `master` to production.
