# Graphite Studio v0.9.0-beta - Clean Isolated Multi-Stage Docker Image
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json tsconfig.node.json vite.config.ts vitest.config.ts index.html ./
COPY public ./public
COPY src ./src

RUN npm run build

FROM nginx:1.27-alpine AS runtime

LABEL org.opencontainers.image.title="Graphite Studio"
LABEL org.opencontainers.image.version="0.9.0-beta"
LABEL org.opencontainers.image.description="Local-first visual node workbench for writing, craft auditing, and multi-model orchestration"

ENV NGINX_PORT=80 \
    OLLAMA_UPSTREAM=http://host.docker.internal:11434

COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${NGINX_PORT}/" >/dev/null || exit 1
