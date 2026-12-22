# Model stage: download the pinned Whisper model (~250 MB). Only depends on
# the model definition, so Docker reuses this layer until the model changes.
FROM oven/bun:1.5.0-alpine AS model
WORKDIR /app
COPY scripts/download-model.ts scripts/
COPY src/transcription/model.ts src/transcription/
RUN bun scripts/download-model.ts /out

# Build stage: bundle the static site with Bun.
FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# Runtime stage: serve the static files with nginx.
FROM nginx:1.30-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=model /out/models /usr/share/nginx/html/models
EXPOSE 80
