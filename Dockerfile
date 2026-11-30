# syntax=docker/dockerfile:1
# Этап 1: сборка сайта
FROM python:3.12-slim AS build
WORKDIR /src
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN python tools/gen_stubs.py && mkdocs build --strict

# Этап 2: только nginx и готовая статика
FROM alpine:3.24
# Версию nginx не фиксируем намеренно: при каждой сборке берём свежие исправления безопасности
# hadolint ignore=DL3018
RUN apk add --no-cache nginx \
 && chown -R nginx:nginx /var/lib/nginx /var/log/nginx /run/nginx
COPY nginx/site.conf /etc/nginx/http.d/default.conf
COPY --from=build --chown=nginx:nginx /src/site /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
CMD ["nginx", "-g", "daemon off;"]
