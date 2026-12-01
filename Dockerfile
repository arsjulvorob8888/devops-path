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
# nginx не пинуем: каждая сборка берёт свежий пакет.
# libcrypto3 и libssl3 уже есть в базе (3.5.9-r0). Один apk add nginx их не поднимает,
# а CVE-2026-124709 закрыт в 3.5.9-r2. --upgrade обновляет именно эти пакеты.
# hadolint ignore=DL3018
RUN apk add --no-cache --upgrade nginx libcrypto3 libssl3 \
 && chown -R nginx:nginx /var/lib/nginx /var/log/nginx /run/nginx
COPY nginx/site.conf /etc/nginx/http.d/default.conf
COPY --from=build --chown=nginx:nginx /src/site /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
CMD ["nginx", "-g", "daemon off;"]
