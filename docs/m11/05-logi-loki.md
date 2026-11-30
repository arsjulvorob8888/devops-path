# 5. Логи: Loki, Alloy и LogQL

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: чем собирать логи, Loki или Elasticsearch</span>

## Термин

- **Loki** — хранилище логов от Grafana Labs. Индексирует только **метки** (`service="site"`), а сам текст хранит сжатыми кусками. Поэтому дешёвое, но поиск по тексту — перебором внутри выбранных меток.
- **Alloy** — агент сбора телеметрии от Grafana Labs (дистрибутив OpenTelemetry Collector): логи, метрики, трейсы. Заменил **Promtail**, который достиг конца поддержки 2 марта 2026 года.
- **Поток (stream)** — все строки с одинаковым набором меток. Как и в Prometheus, меток должно быть мало.
- **LogQL** — язык запросов Loki: селектор потока `{service="site"}`, фильтры `|=` (содержит), `!=`, `|~` (регулярка), парсеры `| json`, `| logfmt`, `| pattern`, и метрики из логов: `count_over_time`, `rate`.

!!! example "Аналогия"
    Elasticsearch — библиотека, где у каждой книги составлен предметный указатель по каждому слову: искать быстро, хранить дорого. Loki — архив с подписанными коробками «сайт, ноябрь»: нашли коробку по наклейке и пролистали.

## Зачем

Метрика говорит «выросло число 404», лог — какие именно URL и откуда. Логи контейнеров живут, пока жив контейнер; после `docker compose down` или перезапуска пода они пропадают. Централизованное хранилище хранит их неделями и показывает рядом с метриками в Grafana.

## Схема

```mermaid
flowchart LR
  C["контейнер site: nginx пишет access_log в stdout"] --> D["Docker: json-file"]
  D -- "docker.sock" --> A["Alloy: discovery.docker → loki.source.docker"]
  A -- "push /loki/api/v1/push" --> L[("Loki")]
  L -- "LogQL" --> G["Grafana: Explore и панель Logs"]
```

## Практика (4 ч)

### 1. Как логи попадают в Loki

nginx в образе сайта пишет `access_log /dev/stdout` (файл `nginx/site.conf` из M6). Docker сохраняет stdout контейнера, Alloy читает его через `docker.sock`. В `compose.yaml` у сервиса `site` есть метка `logs: "true"` — Alloy берёт только такие контейнеры.

`alloy/config.alloy`:

```alloy
// Alloy собирает логи контейнеров с меткой logs=true и отправляет в Loki
discovery.docker "containers" {
  host = "unix:///var/run/docker.sock"
  filter {
    name   = "label"
    values = ["logs=true"]
  }
}

discovery.relabel "containers" {
  targets = discovery.docker.containers.targets
  rule {
    source_labels = ["__meta_docker_container_label_com_docker_compose_service"]
    target_label  = "service"
  }
}

loki.source.docker "containers" {
  host       = "unix:///var/run/docker.sock"
  targets    = discovery.relabel.containers.output
  forward_to = [loki.write.local.receiver]
}

loki.write "local" {
  endpoint {
    url = "http://loki:3100/loki/api/v1/push"
  }
}
```

Конфиг Alloy — это граф компонентов: каждый блок что-то принимает и передаёт дальше (`targets`, `forward_to`). Имя сервиса Compose становится меткой `service`.

!!! danger "docker.sock — это root на хосте"
    Кто может писать в `docker.sock`, может запустить любой контейнер с доступом ко всей машине. Мы монтируем его в Alloy только на чтение (`:ro`) и только на учебном стенде. На серверах логи чаще читают из файлов (`local.file_match` + `loki.source.file`) или через journald.

### 2. Первые запросы

Сгенерируйте немного трафика и подождите 5–10 секунд:

```bash
for p in / /m10/ /nope /nope2 /m11/x; do curl -s -o /dev/null "http://127.0.0.1:8080$p"; done
```

Grafana → **Explore** → источник **Loki** → режим **Code**:

```logql
{service="site"}                               # все строки сайта
{service="site"} |= "404"                      # строки, где есть «404»
{service="site"} != "healthz"                  # без проверок здоровья
```

`/healthz` в логах нет вообще: в `nginx/site.conf` для него стоит `access_log off`, чтобы проверки blackbox каждые 15 секунд не засоряли логи.

### 3. Разбор строк и метрики из логов

Строка access-лога nginx: `172.27.0.1 - - [30/Nov/2026:22:19:37 +0000] "GET /nope HTTP/1.1" 404 146 "-" "curl/8.14.1"`. Парсер `pattern` разбирает её на поля:

```logql
{service="site"} | pattern `<ip> - - [<_>] "<method> <path> <_>" <status> <size> <_>` | status >= 400
sum by (status) (count_over_time({service="site"} | pattern `<ip> - - [<_>] "<method> <path> <_>" <status> <size> <_>` [10m]))
topk(3, sum by (path) (count_over_time({service="site"} | pattern `<ip> - - [<_>] "<method> <path> <_>" <status> <size> <_>` | status >= 400 [10m])))
```

На нашем стенде второй запрос вернул `200 → 2`, `404 → 4` и ещё одну строку **без** `status`: это служебное предупреждение nginx при старте, оно не подходит под шаблон. Третий — топ «битых» URL: `/nope`, `/nope2`, `/m11/x`. Такой запрос — готовая панель «что ищут и не находят».

Через API без Grafana:

```bash
curl -s --get http://127.0.0.1:3100/loki/api/v1/query \
  --data-urlencode 'query=sum(count_over_time({service="site"} |= "\" 404 " [5m]))' | jq '.data.result'
```

Этот запрос выполняет `smoke.sh` в CI.

### 4. Хранение

`loki/loki.yml` — режим «всё в одном процессе» с файловым хранилищем и `retention_period: 168h` (7 дней, чистит compactor). В проде Loki хранит куски в объектном хранилище S3 (в Cloud.ru — Object Storage) и масштабируется по ролям.

!!! warning "Частые ошибки"
    - **Метка с IP, URL или ID запроса.** Каждое значение — новый поток, Loki тормозит и ругается `max streams`. Такие поля разбирают парсером во время запроса.
    - **Запрос без селектора по меткам.** `{}` Loki не примет: нужен хотя бы один матчер, иначе пришлось бы читать всё.
    - **Ставить Promtail по старым инструкциям.** С 2 марта 2026 он не поддерживается. Для переноса есть `alloy convert --source-format=promtail`.
    - **Пароли и токены в логах.** Их нельзя «удалить из одной строки» — маскируйте до записи.

## Квиз

<div class="dp-quiz" data-quiz="m11-05"></div>

## На собеседовании

??? question "Чем собирать и анализировать логи?"
    **Хороший ответ.** Агент на узле или sidecar собирает логи из stdout контейнеров, файлов или journald (Alloy, Fluent Bit, Vector, OpenTelemetry Collector), обогащает метками (сервис, окружение, под) и отправляет в хранилище: Loki, Elasticsearch/OpenSearch, ClickHouse. Смотрят в Grafana или Kibana/OpenSearch Dashboards. Важно: структурированные логи (JSON), единый формат времени, срок хранения, маскирование секретов, алерты по метрикам из логов.

??? question "Loki или Elasticsearch — в чём разница?"
    **Хороший ответ.** Elasticsearch строит полнотекстовый индекс по содержимому: быстрый поиск и аналитика по любым полям, но много памяти и диска, сложнее в эксплуатации. Loki индексирует только метки, текст хранит сжатыми чанками в объектном хранилище: в разы дешевле и проще, хорошо интегрирован с Grafana и Prometheus (те же метки), но поиск по тексту — перебор в выбранных потоках, и плохо переносит высокую кардинальность меток. Loki — для логов эксплуатации, Elasticsearch — когда нужен сложный поиск и аналитика.

<div class="dp-done" data-id="m11-05"></div>

**Источники:** [Loki: обзор](https://grafana.com/docs/loki/latest/get-started/overview/), [LogQL](https://grafana.com/docs/loki/latest/query/), [Парсер pattern](https://grafana.com/docs/loki/latest/query/log_queries/#pattern), [Метки в Loki](https://grafana.com/docs/loki/latest/get-started/labels/), [Alloy: loki.source.docker](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/), [Переход с Promtail на Alloy](https://grafana.com/docs/alloy/latest/set-up/migrate/from-promtail/), [Retention в Loki](https://grafana.com/docs/loki/latest/operations/storage/retention/).
