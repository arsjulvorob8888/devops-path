# 8. Квест-инцидент «Контейнеры живы, а сайт — нет»

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

!!! danger "Четверг, 16:40. Сообщение от разработчика"
    «Перенёс API в Docker Compose. `docker compose ps` — всё Up, а `curl` на /health то рвёт соединение, то пишет db error. И вчера после `docker compose down` пропали все тестовые данные в базе. Что не так?» Задачи: API отвечает 200 и видит базу, данные базы переживают пересоздание контейнеров.

## Подготовка (3 мин)

Нужны Docker и `docker compose` (уроки 1 и 5), пользователь в группе `docker`.

```bash
# Квест M6: «Контейнеры живы, а сайт — нет». Нужны Docker и docker compose из уроков 1 и 5.
rm -rf ~/quest-m6 && mkdir -p ~/quest-m6/app && cd ~/quest-m6
cat > app/app.py <<'PY'
# Мини-API: /health проверяет TCP-доступ к базе
import os, socket
from http.server import BaseHTTPRequestHandler, HTTPServer
BIND = os.environ.get("BIND", "0.0.0.0")
DB = (os.environ.get("DB_HOST", "db"), int(os.environ.get("DB_PORT", "5432")))
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            socket.create_connection(DB, timeout=2).close(); code, body = 200, "ok: db reachable\n"
        except OSError as e:
            code, body = 500, f"db error: {DB[0]}:{DB[1]} {e}\n"
        self.send_response(code); self.end_headers(); self.wfile.write(body.encode())
print(f"listen {BIND}:8000, db {DB}", flush=True)
HTTPServer((BIND, 8000), H).serve_forever()
PY
cat > app/Dockerfile <<'DF'
FROM python:3.12-slim
WORKDIR /app
COPY app.py .
USER nobody
CMD ["python", "app.py"]
DF
cat > .env <<'ENV'
POSTGRES_PASSWORD=quest-only-local
ENV
cat > compose.yaml <<'YML'
services:
  app:
    build: ./app
    ports:
      - "127.0.0.1:8086:8000"
    environment:
      BIND: 127.0.0.1
      DB_HOST: localhost
    depends_on:
      - db
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
YML
cat > .quest-check <<'SH'
#!/usr/bin/env bash
cd ~/quest-m6 || exit 1; fail=0; ok() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
code=$(curl -s -o /tmp/qm6 -w '%{http_code}' --max-time 5 http://127.0.0.1:8086/health)
[[ $code == 200 ]] && ok "API отвечает и видит базу" || bad "API: код $code $(head -c 100 /tmp/qm6 2>/dev/null)"
vol=$(docker compose ps -q db | xargs -r docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}')
[[ -n $vol && ${#vol} -ne 64 ]] && ok "данные базы в именованном томе $vol" || bad "у db нет именованного тома для /var/lib/postgresql/data"
[[ $(docker compose ps --status running -q | wc -l) -eq 2 ]] && ok "оба сервиса запущены" || bad "запущены не все сервисы"
((fail)) && echo "Ещё не всё 🙂" || echo "🎉 Стек работает. Квест пройден!"
exit $fail
SH
chmod +x .quest-check
docker compose up -d --build
echo "Готово: curl -i http://127.0.0.1:8086/health   Проверка: ~/quest-m6/.quest-check"
```

```bash
cd ~/quest-m6
docker compose ps
curl -i http://127.0.0.1:8086/health     # Connection reset by peer
~/quest-m6/.quest-check
```

## Подсказки

??? tip "Подсказка 1: «Up», но соединение рвётся"
    Посмотрите, на каком адресе слушает приложение **внутри** контейнера: `docker compose logs app`. Что значит `127.0.0.1` внутри контейнера? Вспомните урок 4.

??? tip "Подсказка 2: db error"
    Куда подключается приложение? `docker compose exec app env | grep DB`. Для контейнера `localhost` — это он сам. Как сервисы Compose находят друг друга?

??? tip "Подсказка 3: пропавшие данные"
    `docker inspect $(docker compose ps -q db) --format '{{json .Mounts}}'` — какой том подключён и как его зовут? Переживёт ли он `docker compose down -v` или пересоздание? Нужен именованный том.

??? success "Разбор (откройте после попытки)"
    ```bash
    cd ~/quest-m6
    docker compose logs app | tail -1          # listen 127.0.0.1:8000 — только loopback контейнера
    sed -i 's/      BIND: 127.0.0.1/      BIND: 0.0.0.0/' compose.yaml
    sed -i 's/      DB_HOST: localhost/      DB_HOST: db/' compose.yaml
    ```

    В сервис `db` добавьте том, а в конец файла — его объявление:

    ```yaml
      db:
        image: postgres:17-alpine
        environment:
          POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
        volumes:
          - pgdata:/var/lib/postgresql/data
    volumes:
      pgdata:
    ```

    ```bash
    docker compose up -d                       # пересоздаст изменённые сервисы
    sleep 5 && curl -s http://127.0.0.1:8086/health   # ok: db reachable
    ~/quest-m6/.quest-check
    ```

    Если сразу после пересоздания API пишет `db error` — база ещё инициализирует новый том. Подождите несколько секунд, а лучше добавьте `healthcheck` и `depends_on: condition: service_healthy` (урок 5).

    Почему так: «контейнер Up» значит только «процесс жив». Приложение слушало loopback своего network namespace, и проброшенный порт упирался в пустоту. `localhost` в контейнере — сам контейнер, а соседа ищут по имени сервиса через DNS Docker. Образ postgres объявляет `VOLUME`, поэтому без своего тома Compose создавал анонимный том, который легко потерять. Профилактика: healthcheck, который проверяет настоящий ответ, и именованные тома для всех данных.

<div class="dp-done" data-id="m6-quest" data-xp="100" data-label="Квест «Контейнеры живы, а сайт — нет» пройден"></div>

## 🏁 Веха проекта M6

!!! success "Что сделать в своём репозитории DevOps-MyPath"
    1. `Dockerfile` (multi-stage, non-root, HEALTHCHECK), `.dockerignore` и `nginx/site.conf` из урока 6. Критерии: образ меньше 50 МБ, `trivy` без CRITICAL, `hadolint` без предупреждений.
    2. `compose.yaml`, который поднимает сайт на `127.0.0.1:8099` одной командой `docker compose up -d`.
    3. Образ `ghcr.io/<логин>/devops-path:0.6.0` и `sha-<коммит>` в GHCR, пакет публичный (урок 7).
    4. Раздел «Запуск в Docker» в README и запись в CHANGELOG, тег `v0.6.0` (M4).

<div class="dp-done" data-id="m6-milestone" data-xp="100" data-label="Веха M6: Dockerfile сайта, образ в реестре"></div>

## Постмортем (15 мин)

`notes/postmortem-m6.md`: три причины, почему статус Up вводил в заблуждение, какие проверки добавить (healthcheck с реальным запросом, мониторинг в M11).

## Уборка

```bash
cd ~/quest-m6 && docker compose down -v --rmi local && cd ~ && rm -rf ~/quest-m6
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m6-08"></div>

## На собеседовании

??? question "Как проверить статус контейнера и почему Up ещё не значит «работает»?"
    **Хороший ответ.** `docker ps` или `docker compose ps` показывают состояние процесса, `docker inspect --format '{{.State.Health.Status}}'` — результат HEALTHCHECK, `docker logs` — что пишет приложение. Up значит только, что PID 1 жив. Приложение может слушать не тот адрес, не достучаться до базы или зависнуть. Поэтому нужен healthcheck, который делает настоящий запрос (`/healthz`), а в Kubernetes — readiness и liveness probes (M10).

??? question "Чем связаны Docker и Kubernetes?"
    **Хороший ответ.** Docker собирает и запускает контейнеры на одном хосте, Kubernetes оркестрирует их на кластере: планирует по узлам, перезапускает, масштабирует, балансирует, обновляет без простоя. Оба работают с OCI-образами. Сам Kubernetes запускает контейнеры через CRI (containerd, CRI-O), Docker Engine ему не нужен — dockershim удалён в версии 1.24. Образы, собранные Docker, работают в Kubernetes без изменений.

<div class="dp-done" data-id="m6-08"></div>

**Источники:** [Compose: networking](https://docs.docker.com/compose/how-tos/networking/), [Volumes](https://docs.docker.com/engine/storage/volumes/), [Dockerfile HEALTHCHECK](https://docs.docker.com/reference/dockerfile/#healthcheck), [Kubernetes: Dockershim removal FAQ](https://kubernetes.io/blog/2022/02/17/dockershim-faq/).
