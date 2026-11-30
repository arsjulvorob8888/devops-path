# 2. Образы, слои и Dockerfile

<span class="dp-chip">⏱ 7 ч</span> <span class="dp-chip">🎤 вопросы: как устроен образ, CMD vs ENTRYPOINT, COPY vs ADD, RUN, EXPOSE, best practices</span>

## Термин

- **Dockerfile** — рецепт образа: каждая инструкция выполняется по очереди. Основные: `FROM` (база), `WORKDIR`, `COPY`, `RUN` (выполнить при сборке), `ENV`, `ARG` (переменная только для сборки), `USER`, `EXPOSE`, `HEALTHCHECK`, `ENTRYPOINT`, `CMD`.
- **Слои**: `RUN`, `COPY` и `ADD` создают слои файловой системы. Слои неизменяемы, переиспользуются между образами и складываются через overlayfs. Удалить файл в следующем слое — не значит уменьшить образ: он остался в предыдущем.
- **Кэш сборки**: если инструкция и её входные данные не изменились, Docker берёт слой из кэша. Как только один слой изменился, все следующие пересобираются. Отсюда главное правило: **редко меняющееся — выше, часто меняющееся — ниже**.
- **CMD и ENTRYPOINT**: `ENTRYPOINT` — что запускать всегда, `CMD` — аргументы по умолчанию (или команда, если ENTRYPOINT нет). `docker run образ X` заменяет CMD. Форма записи важна: **exec-форма** `["python", "app.py"]` запускает процесс напрямую как PID 1; **shell-форма** `python app.py` запускает его через `/bin/sh -c`, и сигналы до приложения не доходят.
- **COPY и ADD**: `COPY` просто копирует файлы из контекста. `ADD` ещё умеет распаковывать локальные tar-архивы и скачивать по URL. Рекомендация Docker — `COPY`, а `ADD` только когда нужна его магия.
- **EXPOSE** — документация: «приложение слушает этот порт». Порт он **не публикует**, для этого нужен `-p`.
- **Контекст сборки** — папка, которая целиком отправляется сборщику. `.dockerignore` исключает лишнее: `.git`, `node_modules`, секреты.
- **Тег и digest**: `python:3.12-slim` — подвижная метка, её могут перевесить на новую сборку. `python@sha256:…` — неизменная ссылка на конкретный образ.

!!! example "Аналогия"
    Dockerfile — рецепт торта по ярусам. Каждый ярус (слой) пекут один раз и хранят в холодильнике (кэш). Поменяли крем на третьем ярусе — первые два берём из холодильника, а третий и всё, что выше, печём заново. Поэтому крем, который меняется каждый день, кладут сверху.

## Схема

```mermaid
flowchart BT
  L1["FROM python:3.12-slim<br/>слои базового образа"] --> L2["WORKDIR /app"] --> L3["COPY requirements.txt"] --> L4["RUN pip install<br/>(кэш, пока requirements не менялся)"] --> L5["COPY . ↻ меняется при каждом коммите"] --> L6["USER, CMD — метаданные"]
```

## Практика (6 ч)

```bash
mkdir -p ~/lab6/hello && cd ~/lab6/hello
cat > app.py <<'PY'
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers()
        self.wfile.write(f"hello from {os.uname().nodename}, version {os.environ.get('APP_VERSION', 'dev')}\n".encode())
HTTPServer(("0.0.0.0", 8000), H).serve_forever()
PY
echo "# зависимостей пока нет" > requirements.txt
printf '.git\n__pycache__\n*.pyc\n.env\n' > .dockerignore

cat > Dockerfile <<'DF'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
ENV APP_VERSION=1.0
EXPOSE 8000
USER nobody
CMD ["python", "app.py"]
DF

docker build -t hello:1.0 .
docker run -d --name hello -p 8000:8000 hello:1.0 && curl -s http://127.0.0.1:8000/
docker history hello:1.0          # слои и их размер
docker image inspect hello:1.0 --format '{{.Config.Cmd}} {{.Config.User}} {{.Config.ExposedPorts}}'
docker exec hello env | grep APP_ # переменные окружения запущенного контейнера
```

Посмотрите на кэш: поменяйте строку в `app.py` и пересоберите. Шаги до `COPY app.py` будут `CACHED`. Теперь поменяйте `requirements.txt` — `pip install` выполнится снова.

CMD против ENTRYPOINT:

```bash
docker run --rm hello:1.0 python -c "print('CMD заменён')"      # аргументы заменили CMD
cat > Dockerfile.ping <<'DF'
FROM alpine:3.22
ENTRYPOINT ["ping", "-c", "2"]
CMD ["127.0.0.1"]
DF
docker build -q -t pinger -f Dockerfile.ping .
docker run --rm pinger              # ping -c 2 127.0.0.1
docker run --rm pinger 8.8.8.8      # ping -c 2 8.8.8.8: заменился только CMD
docker rm -f hello
```

!!! warning "Частые ошибки"
    - **`COPY . .` перед установкой зависимостей.** Любая правка кода — и пакеты ставятся заново.
    - **`apt-get update` и `apt-get install` в разных `RUN`.** Кэш слоя с `update` устаревает, а install берёт старый список пакетов. Пишите в одном RUN и удаляйте `/var/lib/apt/lists/*`.
    - **Секреты в `ENV`, `ARG` или через `COPY`.** Они остаются в слоях и видны в `docker history`. Нужны build secrets (урок 6) и переменные при запуске.
    - **Нет `.dockerignore`.** В образ попадают `.git` и `.env` с паролями.

## Квиз

<div class="dp-quiz" data-quiz="m6-02"></div>

## На собеседовании

??? question "Как устроен Docker image?"
    **Хороший ответ.** Это набор неизменяемых слоёв файловой системы (tar-архивы изменений) плюс конфигурация в JSON: команда запуска, переменные, пользователь, порты. Описывается манифестом по стандарту OCI, каждый слой адресуется по sha256-хешу содержимого. При запуске слои складываются через overlayfs, сверху добавляется записываемый слой контейнера. Одинаковые слои хранятся и скачиваются один раз.

??? question "В чём разница между ENTRYPOINT и CMD?"
    **Хороший ответ.** ENTRYPOINT задаёт исполняемый файл, CMD — аргументы по умолчанию. `docker run образ args` заменяет только CMD; ENTRYPOINT меняется флагом `--entrypoint`. Типичный паттерн — `ENTRYPOINT ["docker-entrypoint.sh"]` и `CMD ["postgres"]`. Обе инструкции лучше писать в exec-форме, чтобы приложение было PID 1 и получало сигналы.

??? question "Чем COPY отличается от ADD?"
    **Хороший ответ.** COPY копирует файлы и папки из контекста сборки (или из другого этапа через `--from`). ADD дополнительно распаковывает локальные tar-архивы и скачивает файлы по URL. Из-за неявного поведения рекомендуют COPY, а ADD — только для распаковки архива или скачивания с проверкой `--checksum`.

??? question "Для чего EXPOSE в Dockerfile?"
    **Хороший ответ.** Это метаданные: документирует порт, который слушает приложение. Порт наружу он не открывает — для этого `-p 8080:8000` или `-P` (опубликовать все EXPOSE на случайные порты). Compose и оркестраторы могут использовать эту информацию.

??? question "Какие best practices для Dockerfile вы знаете?"
    **Хороший ответ.** Минимальная и свежая база с фиксированным тегом (`-slim`, `alpine`, distroless). Порядок инструкций под кэш. Multi-stage сборка — в итоговом образе только то, что нужно для запуска. Один процесс на контейнер. `USER` без root. Exec-форма CMD. `.dockerignore`. Объединять связанные команды в один RUN и чистить кэши пакетных менеджеров. Никаких секретов в слоях. Проверка hadolint и сканирование trivy в CI.

<div class="dp-done" data-id="m6-02"></div>

**Источники:** [Dockerfile reference](https://docs.docker.com/reference/dockerfile/), [Build cache](https://docs.docker.com/build/cache/), [Building best practices](https://docs.docker.com/build/building/best-practices/), [OCI Image Spec](https://github.com/opencontainers/image-spec).
