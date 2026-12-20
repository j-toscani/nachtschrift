# Build stage: bundle the static site with Bun.
FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ARG APP_VERSION=dev
ENV PUBLIC_APP_VERSION=$APP_VERSION
RUN bun run build

# Runtime stage: serve the static files with nginx.
FROM nginx:1.30-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
