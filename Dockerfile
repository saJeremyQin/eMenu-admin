# Step 1: Use node to build Vite application
FROM node:24-alpine AS build

# Set Work directory
WORKDIR /app

# Copy dependencies config file
COPY package*.json ./

# Install dependencies (use npm ci for deterministic installs and allow legacy peer deps in CI)
# Using --legacy-peer-deps here avoids ERESOLVE failures in the container build.
RUN npm ci --legacy-peer-deps --silent

ARG VITE_USER_POOL_ID
ARG VITE_USER_POOL_CLIENT_ID
ARG VITE_GRAPHQL_ENDPOINT
ARG VITE_APPSYNC_API_KEY
ARG VITE_PRESIGNED_URL_GENERATOR
ARG VITE_RESTAURANT_ASSETS_BUCKET
ARG VITE_DISH_IMAGES_BUCKET
# Copy source code
COPY . .

# Build production version（to dist/）
RUN npm run build

# Step 2: Use Nginx to provide static resources services
FROM nginx:alpine AS production

# Change to my config of nginx
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/nginx.conf

# Copy the output before to nginx static directory
COPY --from=build /app/dist /usr/share/nginx/html

# Listen to port 80
EXPOSE 80

# Start nginx in the foreground. If nginx exits, the container exits too,
# so ECS sees the failure and starts a new task.
CMD ["nginx", "-g", "daemon off;"]

