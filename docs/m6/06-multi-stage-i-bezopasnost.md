# 6. Multi-stage сборка и безопасность образов

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🏁 основа вехи: образ сайта < 50 МБ, trivy без critical</span> <span class="dp-chip">🎤 вопросы: multistage, как уменьшить образ, Go 10 МБ vs Python сотни, критическая CVE, SBOM, docker.sock</span>

## Термин

- **Multi-stage build** — несколько `FROM` в одном Dockerfile. Первый этап собирает (компиляторы, pip, npm), последний получает только результат через `COPY --from=build`. Инструменты сборки в итоговый образ не попадают: он меньше и в нём меньше уязвимостей.
- **Базовые образы**: `debian`/`ubuntu` — привычно, но крупно. `-slim` — урезанный Debian. `alpine` — около 8 МБ, на musl вместо glibc (иногда ломает бинарные пакеты Python). **distroless** и `scratch` — без shell и пакетного менеджера, только приложение. Go-бинарник статический, поэтому живёт в `scratch` на 10 МБ, а Python тянет интерпретатор и библиотеки.
- **Не root**: `USER` с непривилегированным пользователем. Если злоумышленник выйдет из приложения, у него не будет root в контейнере, а значит, меньше шансов на хост.
- **Сканирование уязвимостей**: **Trivy** сверяет пакеты образа с базами CVE. **hadolint** — линтер Dockerfile.
- **SBOM** (Software Bill of Materials) — список всех компонентов образа с версиями. По нему за минуты находят, где лежит уязвимая библиотека. **Подпись образа** (cosign/Sigstore) доказывает, что образ собран вашим CI и не подменён.
- **Секреты при сборке**: `RUN --mount=type=secret` даёт файл только на время одной инструкции, в слои он не попадает.

!!! example "Аналогия"
    Multi-stage — ремонт квартиры. В процессе нужны перфораторы, мешки цемента и стремянки (этап build), но новосёлам вы отдаёте только готовую квартиру с ключами (финальный этап). Инструменты уезжают с бригадой, и через них в дом никто не залезет.

## Схема

```mermaid
flowchart LR
  subgraph B["этап build: python:3.12-slim"]
    R["pip install mkdocs-material"] --> M["mkdocs build → /src/site"]
  end
  subgraph F["финал: alpine:3.24 + nginx"]
    N["nginx, USER nginx, :8080"]
  end
  M -->|"COPY --from=build"| N
  F --> I["devops-path:0.6.0<br/>22 МБ, 0 HIGH/CRITICAL"]
```

## Практика (4 ч) — образ сайта devops-path

В корне своего репозитория `DevOps-MyPath`:

```bash
mkdir -p nginx
cat > nginx/site.conf <<'NG'
server {
    listen 8080;
    root /usr/share/nginx/html;
    index index.html;
    access_log /dev/stdout;
    location = /healthz { access_log off; default_type text/plain; return 200 "ok\n"; }
    location / { try_files $uri $uri/ =404; }
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
NG
cat > .dockerignore <<'DI'
.git
site
.venv*
**/__pycache__
.env
DI
cat > Dockerfile <<'DF'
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
DF

docker build -t devops-path:dev .
docker images devops-path                       # ≈ 22 МБ
docker run -d --name dp -p 127.0.0.1:8099:8080 devops-path:dev
curl -s http://127.0.0.1:8099/healthz && docker exec dp id -u     # ok и 100, не 0
sleep 35 && docker ps --filter name=dp --format '{{.Status}}'      # (healthy)
docker rm -f dp
```

Проверки качества — прямо из контейнеров, ничего не устанавливая:

```bash
docker run --rm -i hadolint/hadolint hadolint --failure-threshold warning - < Dockerfile
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest \
  image --severity HIGH,CRITICAL devops-path:dev
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest \
  image --format cyclonedx devops-path:dev > sbom.cdx.json                 # SBOM
```

Сравните с «наивным» однослойным вариантом: `FROM python:3.12-slim`, всё скопировать и раздавать `python -m http.server`. При проверке 30.11.2026 такой образ весил 229 МБ и содержал 54 уязвимости HIGH, а multi-stage — 22 МБ и 0 HIGH/CRITICAL. Цифры будут меняться со временем, но разница на порядок останется.

!!! info "Почему alpine + apk, а не готовый nginx-unprivileged"
    На 30.11.2026 образ `nginxinc/nginx-unprivileged:1.30-alpine-slim` содержал nginx 1.30.6 с двумя критическими CVE, исправленными в 1.30.7, а пакет `nginx` в Alpine 3.24 уже обновился до 1.30.8. Поэтому сканируйте каждый образ, а не доверяйте названию. В CI (M7) сборка повторяется регулярно, чтобы подтягивать исправления.

!!! warning "Частые ошибки"
    - **`docker.sock` внутрь контейнера** «для удобства». Кто управляет сокетом — тот root на хосте: запустит `--privileged` контейнер с `/` хоста. Мы монтируем сокет только для разового запуска trivy на своей машине.
    - **`apk upgrade` или `apt upgrade` вместо свежего базового образа.** Иногда помогает, но правильнее обновить тег базы и пересобрать.
    - **Игнорировать HIGH/CRITICAL «потому что не используем»** без анализа. Если исправления нет, задокументируйте исключение (`.trivyignore` с причиной и сроком).
    - **Секрет в `ARG`.** Значение видно в `docker history`. Используйте `--mount=type=secret`.

## Квиз

<div class="dp-quiz" data-quiz="m6-06"></div>

## На собеседовании

??? question "Что такое multistage build и зачем несколько FROM?"
    **Хороший ответ.** Каждый `FROM` начинает новый этап. Ранние этапы собирают артефакт с полным набором инструментов, а финальный копирует только результат (`COPY --from=build`). Итоговый образ маленький, в нём нет компиляторов, исходников и кэшей: меньше поверхность атаки и быстрее скачивание. Ещё этапы используют для тестов (`--target test`) и общих баз.

??? question "Как уменьшить размер образа?"
    **Хороший ответ.** Multi-stage сборка. Минимальная база: slim, alpine, distroless, scratch для статических бинарников. Ставить только нужное (`--no-install-recommends`, `pip --no-cache-dir`) и чистить кэши в том же RUN. `.dockerignore`. Меньше слоёв с мусором. Проверить, что занимает место: `docker history`, утилита dive.

??? question "Почему образ на Go весит 10 МБ, а на Python — сотни?"
    **Хороший ответ.** Go компилируется в статический бинарник со всеми зависимостями, ему не нужна ОС — хватает `scratch` или distroless. Python-приложению нужен интерпретатор, стандартная библиотека, pip-пакеты и часто системные библиотеки (libc, libssl), поэтому база — Debian slim (~120 МБ) или alpine. Уменьшают через multi-stage, wheels и distroless-образы для Python.

??? question "Нашли критическую CVE в базовом образе — ваши действия?"
    **Хороший ответ.** Оценить: затронут ли наш сценарий (пакет используется, уязвимость эксплуатируется удалённо), есть ли исправление. Если есть — обновить базовый образ или пакет, пересобрать, прогнать тесты и выкатить, проверить сканером. Если нет — временные меры (убрать пакет, сменить базу, ограничить доступ), задокументировать исключение со сроком. По SBOM найти все остальные образы с этим компонентом. Профилактика — регулярная пересборка и сканирование в CI с блокировкой критических уязвимостей.

??? question "Что такое SBOM и зачем подписывать образы?"
    **Хороший ответ.** SBOM — опись компонентов образа (пакеты, версии, лицензии) в формате SPDX или CycloneDX. Позволяет быстро ответить «где у нас уязвимый log4j». Подпись (cosign) гарантирует происхождение и целостность: кластер можно настроить запускать только подписанные образы из своего CI (supply chain security, M12).

??? question "Почему опасно монтировать docker.sock внутрь контейнера?"
    **Хороший ответ.** Через сокет контейнер управляет Docker-демоном, который работает от root. Он может запустить новый привилегированный контейнер с корнем хоста (`-v /:/host`) и получить полный контроль над машиной. Если доступ нужен (CI-раннеры), используют rootless Docker, Kaniko или BuildKit без демона, отдельные изолированные хосты.

<div class="dp-done" data-id="m6-06"></div>

**Источники:** [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/), [Build secrets](https://docs.docker.com/build/building/secrets/), [Building best practices](https://docs.docker.com/build/building/best-practices/), [Trivy](https://trivy.dev/), [hadolint](https://github.com/hadolint/hadolint), [Docker Engine security: attack surface](https://docs.docker.com/engine/security/#docker-daemon-attack-surface), [Sigstore cosign](https://docs.sigstore.dev/cosign/signing/overview/).
