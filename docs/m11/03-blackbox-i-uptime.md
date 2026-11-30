# 3. Проверки снаружи: blackbox_exporter, uptime и сертификаты

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: whitebox и blackbox, healthcheck, срок сертификата</span>

## Термин

- **Whitebox-мониторинг** — метрики изнутри приложения и сервера (`/metrics`, node_exporter). **Blackbox-мониторинг** — проверка снаружи, как это видит пользователь: ответил ли сайт, с каким кодом, за сколько, жив ли сертификат.
- **blackbox_exporter** — exporter, который по запросу `/probe?module=…&target=…` делает HTTP, TCP, ICMP или DNS-проверку и возвращает результат метриками.
- **Модуль** — тип проверки в `blackbox.yml`: протокол, тайм-аут, какие коды считать успехом.
- **Healthcheck-эндпоинт** — отдельный дешёвый URL (`/healthz`), который отвечает «ok», если приложение готово. Тот же, что в Docker HEALTHCHECK (M6) и пробах Kubernetes (M10).
- **Recording rule** — правило, которое заранее считает тяжёлое выражение и сохраняет как новый ряд. У нас так считается SLI доступности.

!!! example "Аналогия"
    Whitebox — датчики внутри двигателя. Blackbox — тайный покупатель: заходит в магазин как обычный клиент и записывает, открыто ли, сколько ждал и вежливо ли ответили.

## Зачем

Процесс nginx может быть жив, а сайт недоступен: истёк сертификат, сломался DNS, Render положил сервис. Только проверка снаружи ловит всё сразу. Именно её результат — основа SLO из урока 1 и алерта «сайт упал» в вехе модуля.

## Схема

```mermaid
sequenceDiagram
  participant P as Prometheus
  participant B as blackbox:9115
  participant S as сайт
  P->>B: GET /probe?module=http_2xx&target=http://site:8080/healthz
  B->>S: GET /healthz
  S-->>B: 200 ok
  B-->>P: probe_success 1, probe_duration_seconds 0.001, probe_http_status_code 200
```

## Практика (4 ч)

### 1. Модуль проверки

`blackbox/blackbox.yml`:

```yaml
modules:
  # Успех — любой ответ 2xx за 5 секунд
  http_2xx:
    prober: http
    timeout: 5s
    http:
      preferred_ip_protocol: ip4
```

Спросите blackbox напрямую — так же делает Prometheus:

```bash
docker compose exec prometheus wget -qO- 'http://blackbox:9115/probe?module=http_2xx&target=http://site:8080/healthz' | grep '^probe_'
# probe_duration_seconds 0.001138992
# probe_http_status_code 200
# probe_success 1
docker compose exec prometheus wget -qO- 'http://blackbox:9115/probe?module=http_2xx&target=http://site:8080/nope' | grep -E '^probe_(success|http_status_code)'
# probe_http_status_code 404
# probe_success 0
```

Добавьте `&debug=true` к URL — blackbox распишет каждый шаг: DNS, соединение, TLS, ответ. Это первое, что смотрят, когда проверка «красная».

### 2. Трюк с relabel_configs

Prometheus умеет ходить только к одной цели за раз, а нам нужно «сходи в blackbox, но спроси про сайт». Поэтому в `prometheus/prometheus.yml` адрес сайта переносится в параметр:

```yaml
  - job_name: blackbox-http
    metrics_path: /probe
    params:
      module: [http_2xx]
    static_configs:
      - targets:
          - http://site:8080/healthz
        labels:
          env: local
      - targets:
          - https://devops-path-f3e3.onrender.com/
        labels:
          env: prod
    relabel_configs:
      - source_labels: [__address__]      # адрес из targets…
        target_label: __param_target      # …становится параметром ?target=
      - source_labels: [__param_target]
        target_label: instance            # в метке instance — проверяемый URL, а не blackbox
      - target_label: __address__
        replacement: blackbox:9115        # а ходим на самом деле в blackbox
```

В **Status → Targets** у джоба `blackbox-http` две цели — сайт в контейнере и прод на Render. Прод проверяем по `/`: у статического сайта Render нет `/healthz`, он отдаёт 404.

### 3. Метрики проверки и сертификат

```promql
probe_success{job="blackbox-http"}                      # 1 или 0 по каждому URL
probe_duration_seconds{job="blackbox-http"}             # полное время проверки
probe_http_status_code{job="blackbox-http"}
(probe_ssl_earliest_cert_expiry - time()) / 86400       # дней до конца сертификата (только для https)
```

При проверке урока сертификат Render был действителен до 18.02.2027 01:53 МСК — 79 дней. Render продлевает Let's Encrypt сам, но если вы перенесёте сайт на свой сервер, алерт `CertExpiresSoon` из урока 6 предупредит за 14 дней.

!!! note "Если прод в Targets красный, а сайт открывается"
    Значит, контейнеру blackbox не удаётся разрешить внешнее имя. Посмотрите `&debug=true`: ошибка `lookup …: i/o timeout` — проблема DNS в Docker на вашем компьютере, а не сайта. На раннерах GitHub Actions такой проблемы нет, CI проверяет прод.

### 4. SLI доступности — recording rule

`prometheus/rules/site.yml`:

```yaml
groups:
  - name: site-sli
    rules:
      # SLI доступности: доля успешных проверок за 5 минут (0..1)
      - record: site:probe_success:avg5m
        expr: avg_over_time(probe_success{job="blackbox-http"}[5m])
```

Имя по соглашению `уровень:метрика:операция`. Запрос `site:probe_success:avg5m` в UI возвращает, например, `1` — все проверки успешны, `0.4` — успешны 40 %. За 30 дней: `avg_over_time(probe_success{job="blackbox-http"}[30d])` — это и есть SLI для SLO 99,5 %.

### 5. Сломайте и посмотрите

```bash
docker compose stop site
```

Через 15–30 секунд `probe_success{env="local"}` станет `0`, `site:probe_success:avg5m` начнёт падать, в **Alerts** правило `SiteDown` перейдёт в **Pending**, через минуту — в **Firing**. Верните: `docker compose start site`.

!!! warning "Частые ошибки"
    - **Забыть `relabel_configs`.** Prometheus попробует обратиться к URL сайта как к адресу цели, а не к blackbox: цель будет DOWN или вовсе не появится, а `probe_success` не будет.
    - **Проверять `/` тяжёлой страницы.** Healthcheck должен быть дешёвым и не дёргать базу на каждый запрос, иначе мониторинг сам создаёт нагрузку.
    - **Проверять только изнутри сети.** Внутренняя проверка «зелёная», а у пользователей не работает DNS или CDN. Нужна хотя бы одна внешняя точка проверки.
    - **Слишком короткий `timeout`.** Медленный, но рабочий сайт станет «упавшим». Тайм-аут — меньше `scrape_interval`, но с запасом над обычным временем ответа.

## Квиз

<div class="dp-quiz" data-quiz="m11-03"></div>

## На собеседовании

??? question "Чем whitebox-мониторинг отличается от blackbox?"
    **Хороший ответ.** Whitebox — данные изнутри: метрики приложения, логи, состояние процессов и ресурсов; показывает причины и ранние признаки проблем. Blackbox — внешние проверки, как у пользователя: HTTP-код, время ответа, DNS, TLS; показывает симптомы, то, что пользователь уже чувствует. Алерты дежурному лучше строить на симптомах (blackbox, ошибки и задержка запросов), а whitebox использовать для диагностики и предупреждений.

??? question "Как вы узнаете, что скоро истекает TLS-сертификат?"
    **Хороший ответ.** blackbox_exporter при https-проверке отдаёт `probe_ssl_earliest_cert_expiry` — время окончания самого раннего сертификата в цепочке. Алерт: `probe_ssl_earliest_cert_expiry - time() < 14 * 86400`. Для сертификатов, не доступных снаружи, — `x509-certificate-exporter` или метрики cert-manager в Kubernetes. Главное — автоматическое продление (ACME, Let's Encrypt, cert-manager) и алерт как страховка.

??? question "Что должен проверять healthcheck-эндпоинт?"
    **Хороший ответ.** Зависит от назначения. Liveness — что процесс жив и не завис: дёшево, без внешних зависимостей. Readiness — что экземпляр может обслуживать запросы: можно проверить критичные зависимости, но с тайм-аутами и кешем. Внешний uptime-чек — что весь путь пользователя работает (DNS, балансировщик, TLS, приложение). Нельзя делать healthcheck тяжёлым и нельзя, чтобы падение одной зависимости через readiness выключало весь кластер.

<div class="dp-done" data-id="m11-03"></div>

**Источники:** [blackbox_exporter](https://github.com/prometheus/blackbox_exporter), [Конфигурация blackbox](https://github.com/prometheus/blackbox_exporter/blob/master/CONFIGURATION.md), [relabel_config](https://prometheus.io/docs/prometheus/latest/configuration/configuration/#relabel_config), [Recording rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/), [Google SRE: Symptoms Versus Causes](https://sre.google/sre-book/monitoring-distributed-systems/#symptoms-versus-causes-g0sEi4).
