# 3. Тома и данные

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: что будет с данными при удалении контейнера, как сохранить данные БД</span>

## Термин

- **Записываемый слой контейнера** живёт, пока жив контейнер. `docker rm` — и всё, что приложение записало внутрь, исчезло. Поэтому контейнеры считают **одноразовыми**, а данные выносят наружу.
- **Именованный том** (volume) — каталог, которым управляет Docker (`/var/lib/docker/volumes/…`). Переживает удаление контейнера, легко подключается к новому, работает одинаково на любой ОС. Лучший выбор для баз данных.
- **Bind mount** — папка или файл хоста, смонтированные в контейнер (`-v ./nginx.conf:/etc/nginx/conf.d/default.conf:ro`). Удобно для конфигов и разработки. Права и владелец — как на хосте, путь зависит от машины.
- **tmpfs** — в памяти, исчезает при остановке. Для временных и чувствительных файлов.
- **Анонимный том** создаётся, если в образе есть `VOLUME` (как у postgres), а вы не подключили свой. Имя — 64 hex-символа, его легко потерять при `docker compose down -v` или `docker volume prune`.

!!! example "Аналогия"
    Контейнер — номер в гостинице: съехали — горничная всё убрала. Том — ваша камера хранения: вещи остаются, даже если вы переедете в другой номер. Bind mount — вы принесли свой чемодан и открыли его прямо в номере.

## Схема

```mermaid
flowchart LR
  C1["контейнер db v1<br/>(удалён)"] -.-> V[("том pgdata")]
  C2["контейнер db v2"] --> V
  H["~/lab6/nginx.conf<br/>на хосте"] -->|"bind :ro"| N["контейнер nginx"]
  T["tmpfs /tmp"] --> N
```

## Практика (4 ч)

Данные без тома пропадают:

```bash
docker run -d --name pg1 -e POSTGRES_PASSWORD=change-me postgres:17-alpine
sleep 5 && docker exec pg1 psql -U postgres -c "create table t(x int); insert into t values (42);"
docker rm -f pg1
docker run -d --name pg1 -e POSTGRES_PASSWORD=change-me postgres:17-alpine
sleep 5 && docker exec pg1 psql -U postgres -c "select * from t"     # ERROR: relation "t" does not exist
docker rm -f pg1
```

С именованным томом остаются:

```bash
docker volume create pgdata
docker run -d --name pg2 -e POSTGRES_PASSWORD=change-me -v pgdata:/var/lib/postgresql/data postgres:17-alpine
sleep 5 && docker exec pg2 psql -U postgres -c "create table t(x int); insert into t values (42);"
docker rm -f pg2
docker run -d --name pg2 -e POSTGRES_PASSWORD=change-me -v pgdata:/var/lib/postgresql/data postgres:17-alpine
sleep 5 && docker exec pg2 psql -U postgres -tAc "select * from t"   # 42
docker volume inspect pgdata --format '{{.Mountpoint}}'
```

Бэкап базы в контейнере — тем же `pg_dump` из M5, а бэкап тома целиком — через временный контейнер:

```bash
docker exec pg2 pg_dump -U postgres -Fc postgres > ~/lab6/pg2.dump && ls -lh ~/lab6/pg2.dump
docker run --rm -v pgdata:/data:ro -v ~/lab6:/backup alpine:3.22 tar czf /backup/pgdata.tgz -C /data .
docker rm -f pg2 && docker volume rm pgdata
```

Bind mount с конфигом только для чтения:

```bash
mkdir -p ~/lab6/site && echo '<h1>bind mount</h1>' > ~/lab6/site/index.html
docker run -d --name site -p 8081:80 -v ~/lab6/site:/usr/share/nginx/html:ro nginx:1.30-alpine
curl -s http://127.0.0.1:8081/ && echo '<h1>изменено на хосте</h1>' > ~/lab6/site/index.html && curl -s http://127.0.0.1:8081/
docker rm -f site
```

!!! warning "Частые ошибки"
    - **База без тома.** Пересоздали контейнер при обновлении — данные потеряны.
    - **`docker compose down -v` или `docker volume prune` «для чистоты».** Удаляет тома вместе с данными.
    - **Копировать файлы работающей базы** (`tar` тома при запущенном PostgreSQL). Копия может быть несогласованной. Для баз — `pg_dump` или остановка контейнера.
    - **Bind mount без `:ro`** там, где контейнеру не нужно писать.
    - **Права на bind mount.** Контейнер с `USER 1000` не пишет в папку root на хосте.

## Квиз

<div class="dp-quiz" data-quiz="m6-03"></div>

## На собеседовании

??? question "Что будет с данными при удалении контейнера?"
    **Хороший ответ.** Всё, что записано в записываемый слой контейнера, удаляется вместе с ним. Данные в именованных томах и bind mount остаются. Анонимный том остаётся, если не удалять с `-v`, но его трудно найти. Поэтому состояние (базы, загрузки) хранят в томах или внешних сервисах, а контейнеры делают одноразовыми.

??? question "Если контейнер использует данные, как их сохранить при пересоздании?"
    **Хороший ответ.** Подключить именованный том к каталогу данных (`-v pgdata:/var/lib/postgresql/data`) или bind mount на хост. Для баз — плюс регулярный логический бэкап (`pg_dump`) наружу. В Kubernetes то же решают PersistentVolume и PVC (M10).

<div class="dp-done" data-id="m6-03"></div>

**Источники:** [Docker: Volumes](https://docs.docker.com/engine/storage/volumes/), [Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/), [postgres на Docker Hub (раздел PGDATA)](https://hub.docker.com/_/postgres).
