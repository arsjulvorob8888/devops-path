# 4. Grafana: дашборды как код

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: какой дашборд хороший, как хранить дашборды</span>

## Термин

- **Grafana** — веб-интерфейс для графиков и таблиц поверх источников данных (Prometheus, Loki, PostgreSQL и десятки других). Сама данные не хранит.
- **Data source** — подключение к источнику. **Dashboard** — набор **панелей** (panel); у каждой панели — запрос и тип отображения: Stat, Time series, Table, Logs.
- **Provisioning** — Grafana читает источники и дашборды из файлов при старте и следит за изменениями. Так дашборды живут в Git, а не только в базе Grafana.
- **Explore** — режим «просто спросить»: запрос PromQL или LogQL без создания дашборда. Первое место при разборе инцидента.
- **Переменные (variables)** — выпадающие списки вверху дашборда (`$instance`, `$env`), которые подставляются в запросы.

!!! example "Аналогия"
    Prometheus и Loki — склады с данными, Grafana — витрина магазина. Provisioning — планограмма: схема, что на какой полке лежит, по которой витрину собирают одинаково в любом филиале.

## Зачем

Дежурному в 3 часа ночи нужен один экран, где за 10 секунд видно: сайт жив? медленный? что в логах? Дашборд, собранный мышкой, теряется при переустановке и не проходит ревью. Дашборд-код в Git переживает всё и одинаков на стенде и в проде.

## Схема

```mermaid
flowchart LR
  F1["provisioning/datasources/*.yml"] --> G["Grafana"]
  F2["provisioning/dashboards/*.yml"] --> G
  F3["dashboards/site.json"] --> G
  G -- "PromQL" --> P["Prometheus"]
  G -- "LogQL" --> L["Loki"]
```

## Практика (4 ч)

### 1. Вход

Откройте http://127.0.0.1:3000. Без входа вы — **Viewer** (в compose включён анонимный доступ только на чтение). Для правок — **Sign in**: логин `admin`, пароль — содержимое `alertmanager/secrets/grafana_admin_password`. Grafana читает его из файла через переменную `GF_SECURITY_ADMIN_PASSWORD__FILE`: суффикс `__FILE` есть у любой настройки Grafana, и пароль не попадает ни в `compose.yaml`, ни в `docker inspect`.

### 2. Источники данных из файла

`grafana/provisioning/datasources/datasources.yml`:

```yaml
apiVersion: 1
datasources:
  - name: Prometheus
    uid: prometheus
    type: prometheus
    url: http://prometheus:9090
    isDefault: true
  - name: Loki
    uid: loki
    type: loki
    url: http://loki:3100
```

Фиксированный `uid` важен: дашборды ссылаются на источник по нему, и JSON переносится между установками без правок.

### 3. Дашборд «Сайт devops-path»

`grafana/provisioning/dashboards/dashboards.yml` говорит Grafana: «дашборды лежат в `/var/lib/grafana/dashboards`, правки из интерфейса запрещены» (`allowUiUpdates: false`). Откройте **Dashboards → devops-path → Сайт devops-path**. Шесть панелей:

| Панель | Тип | Запрос |
|---|---|---|
| Сайт доступен | Stat, 1 → «ДА», 0 → «НЕТ» | `probe_success{job="blackbox-http"}` |
| SLI доступности за 5 мин | Stat, проценты | `site:probe_success:avg5m` |
| Дней до конца сертификата | Stat | `(probe_ssl_earliest_cert_expiry{job="blackbox-http"} - time()) / 86400` |
| Время ответа | Time series, секунды | `probe_duration_seconds{job="blackbox-http"}` |
| Ответы 404 по логам nginx | Time series | `sum(count_over_time({service="site"} \|= "\" 404 " [5m]))` |
| Логи сайта | Logs | `{service="site"}` |

### 4. Правка дашборда через Git

1. Войдите как admin, откройте дашборд, **Edit** → добавьте панель «Память узла, %» с запросом `100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)`, единица — Percent (0–100).
2. Сохранить не получится — дашборд из provisioning. Нажмите **Export → Export as JSON**, скопируйте JSON.
3. Замените им `grafana/dashboards/site.json` (оставьте `"uid": "devops-path-site"`, увеличьте `"version"`).
4. Через 10–20 секунд Grafana подхватит файл сама. Мы проверили: после смены `title` в файле API Grafana вернул новое название через 20 секунд без перезапуска.
5. Закоммитьте JSON — теперь дашборд проходит код-ревью.

### 5. Explore

**Explore** → источник Prometheus → `rate(prometheus_http_requests_total[5m])`, затем переключитесь на Loki → `{service="site"} |= "404"`. Кнопка **Split** показывает метрики и логи рядом с общим временем — так ищут связь «всплеск ошибок ↔ строки в логах».

!!! warning "Частые ошибки"
    - **Дашборд на 40 панелей.** Наверху — то, что отвечает «всё ли хорошо» (симптомы, SLO), ниже — детали для диагностики. Остальное — отдельные дашборды.
    - **Пароль admin в `environment:` compose-файла.** Он виден в Git и в `docker inspect`. Используйте `__FILE` и секреты.
    - **Grafana открыта в интернет с `admin/admin`.** Порты стенда привязаны к `127.0.0.1` не случайно.
    - **Менять дашборды только в интерфейсе.** При переустановке всё пропадёт; правьте JSON в Git.

## Квиз

<div class="dp-quiz" data-quiz="m11-04"></div>

## На собеседовании

??? question "Как хранить дашборды Grafana, чтобы не потерять их?"
    **Хороший ответ.** Как код: JSON дашбордов и YAML источников данных в Git, загрузка через provisioning при старте или через API и Terraform-провайдер Grafana, в Kubernetes — ConfigMap с sidecar или Grafana Operator. Для генерации — Grafonnet (Jsonnet) или Foundation SDK. Фиксированные uid источников и дашбордов, ревью изменений и запрет правок в UI для «боевых» дашбордов.

??? question "Какой дашборд вы считаете хорошим?"
    **Хороший ответ.** Отвечает на конкретный вопрос для конкретной аудитории. Сверху — симптомы и SLO (доступность, ошибки, задержка p95/p99, трафик — золотые сигналы или RED), ниже — ресурсы и зависимости (USE). Единицы и пороги подписаны, цвета значат одно и то же, переменные для окружения и сервиса, ссылки на runbook и логи. Минимум панелей, никаких средних там, где нужны перцентили.

<div class="dp-done" data-id="m11-04"></div>

**Источники:** [Grafana: Provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/), [Конфигурация Grafana и переменные окружения](https://grafana.com/docs/grafana/latest/setup-grafana/configure-grafana/), [Grafana в Docker](https://grafana.com/docs/grafana/latest/setup-grafana/installation/docker/), [Explore](https://grafana.com/docs/grafana/latest/explore/), [Лучшие практики дашбордов](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/).
