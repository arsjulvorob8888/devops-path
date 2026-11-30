# 5. Docker Compose: стек из нескольких сервисов

<span class="dp-chip">⏱ 7 ч</span> <span class="dp-chip">🎤 вопросы: как перезапускать контейнер после рестарта сервера, depends_on, переменные и секреты в Compose</span>

## Термин

- **Docker Compose** описывает приложение из нескольких контейнеров в одном файле `compose.yaml`: сервисы, сети, тома, переменные. Одна команда `docker compose up -d` поднимает всё, `down` — останавливает и удаляет.
- **Проект** — папка с compose.yaml. Имя проекта (по умолчанию имя папки) становится префиксом контейнеров, сети и томов: `shop-db-1`, `shop_default`, `shop_pgdata`.
- **Сервис** — описание контейнера: `image` или `build`, `ports`, `environment`, `volumes`, `depends_on`, `healthcheck`, `restart`.
- **depends_on** задаёт порядок запуска. Без условия Compose ждёт только *старта* контейнера, а не готовности. `condition: service_healthy` ждёт, пока healthcheck зависимости не станет healthy.
- **restart**: `no` (по умолчанию), `on-failure`, `always`, `unless-stopped` — перезапуск после падения и после рестарта Docker или сервера.
- **Переменные**: `.env` рядом с compose.yaml подставляется в `${VAR}` при разборе файла. `environment:` и `env_file:` передают переменные в контейнер. `.env` с паролями — в `.gitignore`, а в репозиторий кладут `.env.example`.

!!! example "Аналогия"
    Compose — партитура для оркестра. Каждый сервис — инструмент со своей партией, а `docker compose up` — взмах дирижёра. `depends_on` с healthcheck — «скрипки вступают, когда виолончели настроились», а не просто «когда сели на стулья».

## Схема

```mermaid
flowchart LR
  U["curl 127.0.0.1:8088"] --> W["web<br/>nginx-unprivileged"]
  W -->|"http://app:8000"| A["app<br/>build: ./app"]
  A -->|"db:5432"| D[("db<br/>postgres:17-alpine<br/>healthcheck")]
  D --- V[("том pgdata")]
```

## Практика (6 ч)

```bash
mkdir -p ~/lab6/stack/app ~/lab6/stack/nginx && cd ~/lab6/stack
cat > app/app.py <<'PY'
# Мини-API: / проверяет TCP-доступ к базе
import os, socket
from http.server import BaseHTTPRequestHandler, HTTPServer
DB = (os.environ.get("DB_HOST", "db"), 5432)
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            socket.create_connection(DB, timeout=2).close(); code, body = 200, "ok: db reachable\n"
        except OSError as e:
            code, body = 500, f"db error: {e}\n"
        self.send_response(code); self.end_headers(); self.wfile.write(body.encode())
HTTPServer(("0.0.0.0", 8000), H).serve_forever()
PY
cat > app/Dockerfile <<'DF'
FROM python:3.12-slim
WORKDIR /app
COPY app.py .
USER nobody
CMD ["python", "app.py"]
DF
cat > nginx/default.conf <<'NG'
server {
    listen 8080;
    location / {
        proxy_pass http://app:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
NG
echo "POSTGRES_PASSWORD=change-me" > .env && echo "POSTGRES_PASSWORD=" > .env.example
printf '.env\n' > .gitignore

cat > compose.yaml <<'YML'
services:
  web:
    image: nginxinc/nginx-unprivileged:1.30-alpine-slim
    ports:
      - "127.0.0.1:8088:8080"
    volumes:
      - ./nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - app
    restart: unless-stopped
  app:
    build: ./app
    environment:
      DB_HOST: db
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: shop
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d shop"]
      interval: 5s
      timeout: 3s
      retries: 10
    restart: unless-stopped
volumes:
  pgdata:
YML

docker compose config --quiet && echo "compose.yaml валиден"
docker compose up -d --build
docker compose ps                     # db (healthy), app и web запустились после него
curl -s http://127.0.0.1:8088/        # ok: db reachable
docker compose logs -f app            # Ctrl+C
docker compose exec db psql -U postgres -d shop -c "create table t(x int); insert into t values (42);"
docker compose down && docker compose up -d
sleep 5 && docker compose exec db psql -U postgres -d shop -tAc "select x from t"   # 42 — том сохранился
docker compose down -v                # -v удалит и том с данными
```

!!! warning "Частые ошибки"
    - **`depends_on` без условия** и «база ещё не готова» при старте. Нужны healthcheck и `condition: service_healthy`, а приложение всё равно должно уметь переподключаться.
    - **`.env` с паролями в Git.** В репозиторий — только `.env.example`.
    - **`version: "3.8"` в начале файла.** Поле устарело, современный Compose его игнорирует и предупреждает.
    - **Публиковать порты всех сервисов.** Снаружи нужен только вход (web), остальные общаются по внутренней сети.
    - **Compose как продакшен-оркестратор для многих серверов.** Он для одного хоста; кластер — Kubernetes (M10).

## Квиз

<div class="dp-quiz" data-quiz="m6-05"></div>

## На собеседовании

??? question "Как сделать, чтобы контейнер перезапускался после рестарта сервера?"
    **Хороший ответ.** Политика перезапуска: `docker run --restart unless-stopped` или `restart: unless-stopped` в compose. `always` поднимает контейнер всегда, `unless-stopped` — если его не остановили вручную, `on-failure[:N]` — только при ненулевом коде. Сам Docker должен стартовать при загрузке: `systemctl enable docker`. Изменить политику у работающего контейнера: `docker update --restart unless-stopped имя`.

??? question "Как в контейнере изменить ресурсы на лету?"
    **Хороший ответ.** `docker update --memory 512m --cpus 1.5 имя` меняет лимиты cgroups без перезапуска (уменьшение памяти ниже текущего потребления может не пройти). В Compose лимиты задаются в `deploy.resources.limits` или `mem_limit`/`cpus` и применяются при пересоздании. В Kubernetes есть in-place resize подов в новых версиях.

??? question "Как передать секреты в контейнер в Compose?"
    **Хороший ответ.** Минимум — переменные из `.env`, который не попадает в Git. Лучше — `secrets:` в Compose: файл монтируется в `/run/secrets/имя`, многие образы читают `*_FILE` (например `POSTGRES_PASSWORD_FILE`). Секреты не должны попадать в образ, `docker history` и логи. В продакшене — хранилище секретов (Vault, Lockbox, секреты CI, M12).

<div class="dp-done" data-id="m6-05"></div>

**Источники:** [Compose file reference](https://docs.docker.com/reference/compose-file/), [Control startup order](https://docs.docker.com/compose/how-tos/startup-order/), [Environment variables](https://docs.docker.com/compose/how-tos/environment-variables/), [Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/), [docker update](https://docs.docker.com/reference/cli/docker/container/update/).
