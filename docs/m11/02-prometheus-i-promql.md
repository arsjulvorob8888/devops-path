# 2. Prometheus и PromQL

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: типы метрик, histogram и summary, кардинальность, service discovery</span>

## Термин

- **Prometheus** — база временных рядов (TSDB) и сборщик: каждые `scrape_interval` секунд забирает текст с `/metrics` у целей (targets).
- **Exporter** — программа, которая переводит чужие данные в формат Prometheus: `node_exporter` (метрики Linux), `blackbox_exporter` (проверки снаружи), экспортеры для PostgreSQL, nginx и сотен других.
- **Временной ряд** — имя метрики + набор меток: `node_cpu_seconds_total{cpu="0", mode="idle"}`. Каждая уникальная комбинация меток — отдельный ряд.
- **Типы метрик:** **counter** (только растёт: запросы, байты; смотрят его скорость `rate`), **gauge** (вверх-вниз: память, температура), **histogram** (счётчики по бакетам `_bucket{le="…"}` + `_sum` + `_count`; перцентили считаются на сервере), **summary** (перцентили считает само приложение, их нельзя складывать между экземплярами).
- **PromQL** — язык запросов: выборка по меткам, функции `rate`, `increase`, агрегации `sum by (…)`, `avg`, `topk`.
- **Кардинальность** — число рядов. Метка с уникальными значениями (user_id, полный URL) порождает миллионы рядов и «кладёт» Prometheus.

!!! example "Аналогия"
    Counter — одометр: важно не само число, а сколько километров проехали за час. Gauge — спидометр. Histogram — ящики для сортировки писем по весу: «до 100 г», «до 500 г», «до 1 кг» — по ним видно, сколько тяжёлых.

## Зачем

PromQL спрашивают почти на каждом собеседовании, где есть мониторинг: «как посчитать RPS», «как найти p95», «почему rate, а не сам счётчик». А все алерты из урока 6 — это PromQL-выражения.

## Схема

```mermaid
flowchart LR
  N["node-exporter :9100/metrics"] -- "scrape 15s" --> P[("Prometheus TSDB")]
  AM["alertmanager :9093/metrics"] -- "scrape" --> P
  P2["сам Prometheus :9090/metrics"] -- "scrape" --> P
  P -- "PromQL" --> UI["UI :9090, Grafana"]
```

## Практика (5 ч)

### 1. Поднимите стек мониторинга

Все конфиги — в каталоге [`monitoring/`](https://github.com/arsjulvorob8888/devops-path/tree/main/monitoring) репозитория курса. Нужен Docker с Compose из M6.

```bash
git clone https://github.com/arsjulvorob8888/devops-path.git && cd devops-path/monitoring
printf '%s' 'заполним в уроке 6' > alertmanager/secrets/telegram_token
printf '%s' '0' > alertmanager/secrets/telegram_chat_id
printf '%s' "$(openssl rand -base64 18)" > alertmanager/secrets/grafana_admin_password
chmod 644 alertmanager/secrets/telegram_token alertmanager/secrets/telegram_chat_id alertmanager/secrets/grafana_admin_password
docker compose up -d --build --wait
docker compose ps
```

Если порт 8080 занят, запустите `SITE_PORT=18080 docker compose up -d --build --wait`. Все порты открыты только на `127.0.0.1`.

Откройте http://127.0.0.1:9090 → **Status → Targets**: шесть целей в состоянии **UP** (prometheus, node, alertmanager, blackbox и две blackbox-проверки, о них — в уроке 3). Если какая-то DOWN, ошибка написана рядом.

### 2. Конфиг сбора

`prometheus/prometheus.yml` (фрагмент):

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]

  - job_name: node
    static_configs:
      - targets: ["node-exporter:9100"]
```

`job_name` становится меткой `job`, адрес цели — меткой `instance`. Посмотрите сырой текст: `docker compose exec prometheus wget -qO- node-exporter:9100/metrics | grep '^node_memory_MemAvailable'`.

Перед перезапуском всегда проверяйте конфиг:

```bash
docker run --rm -v "$PWD/prometheus:/etc/prometheus:ro" --entrypoint promtool prom/prometheus:v3.16.0 \
  check config /etc/prometheus/prometheus.yml
# SUCCESS: /etc/prometheus/prometheus.yml is valid prometheus config file syntax
curl -X POST http://127.0.0.1:9090/-/reload     # перечитать без перезапуска (включено флагом --web.enable-lifecycle)
```

### 3. PromQL по шагам

Вводите в поле **Query** на http://127.0.0.1:9090 (вкладка Table или Graph). Все запросы проверены на этом стеке.

```promql
up                                                     # 1 — цель доступна, 0 — нет
node_memory_MemAvailable_bytes / 1024 / 1024           # свободная память в МиБ (gauge)
100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)    # % занятой памяти
rate(node_cpu_seconds_total{mode="idle"}[5m])          # доля простоя каждого ядра (counter → скорость)
100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])))   # % загрузки CPU узла
sum by (code) (rate(prometheus_http_requests_total[5m]))     # запросов в секунду к Prometheus по кодам ответа
increase(prometheus_http_requests_total{handler="/api/v1/query"}[5m])         # сколько запросов за 5 минут
histogram_quantile(0.95, sum by (le) (rate(prometheus_http_request_duration_seconds_bucket[5m])))   # p95 времени ответа
topk(3, count by (__name__) ({__name__=~".+"}))       # три метрики с наибольшим числом рядов
prometheus_tsdb_head_series                            # сколько рядов сейчас в памяти
```

Наблюдения:

- `increase` возвращает дробное число (у нас было `8.42`) — Prometheus экстраполирует на края окна. Это нормально.
- `rate` применяют **только к counter** и только потом агрегируют: сначала `rate`, затем `sum`. Наоборот — ошибка: при перезапуске сервиса счётчик сбрасывается, и `rate` умеет это учитывать только на «сырых» рядах.
- Для `histogram_quantile` агрегация обязательно сохраняет метку `le`.

### 4. Кардинальность

`topk(3, count by (__name__) …)` показывает, какие метрики раздувают базу. На нашем стенде в топе были метрики самого Alertmanager — сотни рядов, это немного. Теперь представьте метку `path` с каждым URL сайта или `user_id`: каждое новое значение — новый ряд в памяти. Правило: в метках — только значения из небольшого конечного набора (код ответа, метод, имя сервиса).

### 5. Как Prometheus находит цели

`static_configs` — список адресов руками. В реальных системах цели находят автоматически (**service discovery**): `kubernetes_sd_configs` (поды и сервисы из API Kubernetes), `consul_sd_configs`, `ec2_sd_configs`, `file_sd_configs` (JSON-файл, который пишет Ansible или Terraform), `docker_sd_configs`. В Kubernetes обычно ставят Prometheus Operator и описывают цели объектами `ServiceMonitor` и `PodMonitor`.

!!! warning "Частые ошибки"
    - **`sum(...)` до `rate(...)`.** `rate(sum(x)[5m])` неверно учитывает сбросы счётчиков. Правильно: `sum(rate(x[5m]))`.
    - **Окно `rate` меньше двух интервалов сбора.** При `scrape_interval: 15s` окно `[15s]` часто даёт пусто. Берите минимум `[1m]`, для алертов — `[5m]`.
    - **Цель DOWN с `connection refused`.** Внутри Compose обращаемся по имени сервиса (`node-exporter:9100`), а не по `localhost` — `localhost` внутри контейнера Prometheus — это он сам.
    - **Опасные метки.** ID пользователя, сессии или запроса в метке = взрыв кардинальности. Такие данные — в логи.

## Квиз

<div class="dp-quiz" data-quiz="m11-02"></div>

## На собеседовании

??? question "Какие типы метрик есть в Prometheus? Чем histogram отличается от summary?"
    **Хороший ответ.** Counter (монотонно растёт, смотрим `rate`/`increase`), gauge (произвольное значение), histogram (бакеты `_bucket{le}`, `_sum`, `_count`) и summary (готовые квантили от клиента плюс `_sum`, `_count`). Histogram дешевле для клиента, бакеты можно агрегировать между экземплярами и считать любые перцентили на сервере через `histogram_quantile`, но точность зависит от границ бакетов. Summary точнее для одного экземпляра, но квантили нельзя складывать между подами, и набор квантилей фиксируется в коде. Есть ещё native histograms — бакеты без ручных границ.

??? question "Что такое кардинальность и как одной меткой положить Prometheus?"
    **Хороший ответ.** Кардинальность — число уникальных временных рядов, то есть комбинаций имени и меток. Каждый активный ряд занимает память в head-блоке. Если добавить метку с неограниченными значениями (user_id, request_id, полный URL с параметрами, IP клиента), число рядов растёт с каждым пользователем, Prometheus съедает память и падает по OOM. Защита: ревью меток, `metric_relabel_configs` для удаления, `sample_limit` и `label_limit` в scrape-конфиге, мониторинг `prometheus_tsdb_head_series`.

??? question "Как работает service discovery в Prometheus?"
    **Хороший ответ.** Вместо статического списка Prometheus периодически запрашивает источник (API Kubernetes, Consul, облако, файл) и получает список целей со служебными метками `__meta_*`. Через `relabel_configs` из них формируют адрес, `job`, `instance` и бизнес-метки, лишние цели отбрасывают (`action: keep/drop`). В Kubernetes это `kubernetes_sd_configs` с ролями node, pod, service, endpoints, а с Prometheus Operator — ServiceMonitor и PodMonitor.

??? question "Чем Prometheus отличается от VictoriaMetrics и Zabbix?"
    **Хороший ответ.** Prometheus — pull-модель, PromQL, локальная TSDB на одном узле, без встроенной долгой и кластерной записи (для этого remote_write в Thanos, Mimir или VictoriaMetrics). VictoriaMetrics — совместимая с PromQL (MetricsQL) база, экономнее по памяти и диску, есть кластерная версия, принимает и push, и pull. Zabbix — классический мониторинг серверов и сети с агентами, шаблонами, веб-интерфейсом и SQL-базой; хорош для «железа» и SNMP, хуже подходит для динамических контейнеров и метрик с метками.

<div class="dp-done" data-id="m11-02"></div>

**Источники:** [Prometheus: Getting started](https://prometheus.io/docs/prometheus/latest/getting_started/), [Типы метрик](https://prometheus.io/docs/concepts/metric_types/), [Основы PromQL](https://prometheus.io/docs/prometheus/latest/querying/basics/), [Функции PromQL](https://prometheus.io/docs/prometheus/latest/querying/functions/), [Histograms и summaries](https://prometheus.io/docs/practices/histograms/), [Именование и метки](https://prometheus.io/docs/practices/naming/), [Конфигурация и service discovery](https://prometheus.io/docs/prometheus/latest/configuration/configuration/).
