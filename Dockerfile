# syntax=docker/dockerfile:1
# Этап 1: сборка сайта
FROM python:3.15-slim AS build
WORKDIR /src
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN python tools/gen_stubs.py && mkdocs build --strict

# Этап 2: только nginx и готовая статика
FROM alpine:3.24
# nginx не пинуем: каждая сборка берёт свежий пакет.
# Пакеты базы один apk add nginx не поднимает.
# CVE-2026-107494 закрыт в libssl3 и libcrypto3 3.5.10-r0,
# CVE-2026-140044 — в busybox, busybox-binsh и ssl_client 1.37.0-r32.
# post-upgrade busybox создаёт пользователя klogd. Если он появится раньше nginx,
# klogd заберёт uid 100, а чарт запускает сайт именно как uid 100 / gid 101.
# hadolint ignore=DL3018
RUN addgroup -S -g 101 nginx \
 && adduser -S -D -H -u 100 -h /var/lib/nginx -s /sbin/nologin -G nginx -g nginx nginx \
 && apk add --no-cache --upgrade \
      nginx libcrypto3 libssl3 busybox busybox-binsh ssl_client \
 && chown -R nginx:nginx /var/lib/nginx /var/log/nginx /run/nginx
COPY nginx/site.conf /etc/nginx/http.d/default.conf
COPY --from=build --chown=nginx:nginx /src/site /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
CMD ["nginx", "-g", "daemon off;"]
