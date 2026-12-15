# eMenu Admin

The web console for **eMenu**, a table-ordering system for restaurants. Restaurant owners use it to set up their restaurant, manage the menu with photos, and invite their waiters. Waiters then take orders at the table in the [mobile app](https://github.com/saJeremyQin/eMenuApp).

It's a React single-page app that talks to the [eMenu backend](https://github.com/saJeremyQin/eMenu-backend) (AWS AppSync GraphQL, Cognito, S3). In production it's served from `admin.emenu.au` as static files: a private S3 bucket behind Amazon CloudFront, with HTTPS.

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
| Hosting | Private S3 bucket behind CloudFront (Origin Access Control); HTTPS with an ACM certificate |
| Infrastructure as code | Terraform (AWS provider 6.x), remote state in S3 |
| CI/CD | GitHub Actions with OIDC (no stored AWS keys) |

## Architecture

```
 Browser ──HTTPS──▶ CloudFront (admin.emenu.au) ──signed request──▶ private S3 bucket
                     ├─ TLS (ACM certificate, us-east-1)              index.html, assets/*
                     ├─ viewer-request function: app routes → /index.html
                     └─ HTTP → HTTPS redirect, security headers

 The app in the browser then calls:
   • Cognito            sign-in, tokens
   • AppSync GraphQL    restaurant, menu, waiters
   • Presigned-URL Lambda + S3   image uploads
```

- **Settings are baked in at build time:** Vite inlines the `VITE_*` values into the JavaScript. CI builds with the prod Environment's values, so the same code builds for any backend.
- **App routes:** React Router handles paths like `/dishes` or `/waiter-register?token=…` in the browser, but S3 only holds `index.html` and the files under `assets/`. A CloudFront Function sends every path without a file extension to `index.html`; real files are served as they are, so a missing script stays an error instead of becoming an HTML page.
- **The bucket is never public:** all four Block Public Access settings are on, and the bucket policy only lets this CloudFront distribution read it.
- **Nothing to run or scale:** no servers or containers, so the site is always on and costs about a dollar a month at this size.

## Project structure

```
src/
  pages/            One folder per screen: dishes, dish types, waiters, restaurant, sign-up for waiters
  components/       Shared UI: layouts, navigation, route guards, ImageUploader, table rows
  store/            Redux slices (user, restaurant, dish types, dishes) and the store
  lib/permissions.js  What each role may see and do
  config/           Backend endpoints and bucket names, read from VITE_* variables
  tests/            Integration tests, Playwright end-to-end tests and test setup
infra/              Terraform: S3 bucket, CloudFront and its function, ACM certificate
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

[`infra/`](infra/) is one small Terraform stack for prod, applied by hand. It rarely changes, so only the application is deployed from CI. There is no dev site: in development the app runs on `localhost` against the dev backend.

| File | Resources |
|---|---|
| `s3.tf` | Private bucket with Block Public Access and a policy that only lets the distribution read it |
| `cloudfront.tf` | Distribution with Origin Access Control, managed caching and security headers policies, HTTPS only |
| `cf-function.js` | CloudFront Function that sends app routes to `index.html` |
| `acm.tf` | Certificate for `admin.emenu.au` in us-east-1 (the only region CloudFront takes certificates from) |

```bash
cd infra
AWS_PROFILE=emenu-prod terraform init -backend-config=backend-prod.hcl
AWS_PROFILE=emenu-prod terraform apply -var-file=prod.tfvars
```

- `allowed_account_ids` stops Terraform from running against the wrong AWS account.
- The `emenu.au` DNS zone is in another AWS account, so two records are added there by hand: the certificate's validation CNAME (output `cert_validation_records`; keep it, it also renews the certificate) and the `admin.emenu.au` alias A/AAAA records pointing at `cloudfront_domain_name`.
- Every resource is tagged `Project=emenu`, `Component=admin`, `Environment=prod` through the provider's `default_tags`.

## Deployment

[`deploy.yml`](.github/workflows/deploy.yml):

| Event | What runs |
|---|---|
| Pull request into `dev` or `master`, push to `dev` | Lint, tests with coverage, build. No AWS access |
| Push to `master` | The same, then approval in the `prod` GitHub Environment, then build with prod settings, upload to S3 and invalidate CloudFront |

- **No stored AWS keys:** the deploy job assumes an IAM role through GitHub's OIDC provider. The role trusts only this repository's `prod` Environment.
- **Caching:** files under `assets/` have a content hash in their name, so they're cached for a year and old ones are kept for anyone with the admin already open. `index.html` is revalidated on every request, and the invalidation clears CloudFront's copies after each deploy.
- **Settings:** the prod Environment holds the 7 `VITE_*` values, `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID` and `AWS_ROLE_ARN`. The job stops early if one is missing.

## Architecture history

Until December 2026 the admin ran as an nginx container on Amazon ECS Fargate behind an Application Load Balancer, in its own VPC, with images in ECR. It worked, but the load balancer alone cost around US$20 a month with no users, so the service was switched off between releases. Each time it came back, the new load balancer had a new DNS name, so DNS had to be updated, and invite links didn't work while it was off.

The admin is a static single-page app, so S3 and CloudFront do the same job without servers: always on, about a dollar a month, and nothing to turn on at launch. The ECS version is kept at the tag [`ecs-fargate-final`](https://github.com/saJeremyQin/eMenu-admin/tree/ecs-fargate-final) (Terraform modules for the VPC, ECS and ALB, the Dockerfile, nginx config and the image pipeline).

## Related projects

- **[eMenu Web](https://github.com/saJeremyQin/emenu-web):** the landing site at [emenu.au](https://emenu.au)
- **eMenu Admin** (this repository)
- **[eMenu Backend](https://github.com/saJeremyQin/eMenu-backend):** the GraphQL API, on AWS with MongoDB Atlas
- **[eMenu App](https://github.com/saJeremyQin/eMenuApp):** the React Native app waiters use at the table

## Branching

`feature/*` → `dev` → `master`. Every change is merged through a pull request; `master` deploys to production after approval.
