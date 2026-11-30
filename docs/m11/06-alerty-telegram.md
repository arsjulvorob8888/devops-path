# 6. Алерты: правила, Alertmanager и Telegram

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: хороший алерт, маршрутизация в разные каналы, on-call</span>

## Термин

- **Правило алерта** — PromQL-выражение (`expr`), которое Prometheus проверяет каждые `evaluation_interval`. Пока выражение возвращает ряды, алерт **Pending**; продержалось дольше `for` — **Firing**, и Prometheus отправляет его в Alertmanager.
- **Alertmanager** — отдельный сервис: группирует алерты, убирает дубли, глушит (silence), подавляет зависимые (inhibit) и рассылает по **receivers**: Telegram, почта, Slack, webhook, PagerDuty.
- **Маршрут (route)** — дерево правил «какие алерты кому»: по меткам (`severity="critical"`, `team="web"`).
- **group_wait / group_interval / repeat_interval** — сколько ждать перед первым сообщением группы, как часто сообщать о новых алертах в группе и как часто напоминать о тех же.
- **Silence** — временно не присылать алерты по матчеру (плановые работы). **Inhibit** — не присылать B, пока горит A («сайт упал» глушит «сайт медленный»).
- **Runbook** — инструкция «что делать», ссылка на неё — в аннотации алерта.

!!! example "Аналогия"
    Prometheus — датчик дыма, Alertmanager — диспетчер пожарной охраны: собирает звонки соседей об одном пожаре в один вызов, не шлёт машину на «учения» (silence) и не отправляет отдельный вызов «пахнет дымом», когда дом уже горит (inhibit).

## Зачем

Это веха M11: «сайт упал» → сообщение в Telegram за пару минут, без ложных срабатываний. Хороший алерт — тот, после которого человек делает что-то конкретное. Плохие алерты (шумят, срабатывают на всплеск, не говорят, что делать) приучают их игнорировать — и настоящий пропускают.

## Схема

```mermaid
stateDiagram-v2
  [*] --> Inactive
  Inactive --> Pending: expr вернул ряды
  Pending --> Inactive: условие прошло раньше for
  Pending --> Firing: держится дольше for (1m)
  Firing --> Inactive: условие прошло (resolved)
  Firing --> Alertmanager: отправка
  Alertmanager --> Telegram: group_wait 30s, затем repeat_interval
```

## Практика (4 ч)

### 1. Правила

`prometheus/rules/site.yml` (алерты):

```yaml
groups:
  - name: site-alerts
    rules:
      - alert: SiteDown
        expr: probe_success{job="blackbox-http"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Сайт {{ $labels.instance }} недоступен"
          description: "blackbox не получает 2xx уже больше минуты (среда {{ $labels.env }})."
          runbook_url: "https://devops-path-f3e3.onrender.com/m11/07-kvest-incident/"

      - alert: SiteSlow
        # and probe_success == 1: упавший сайт «медленным» не считаем
        expr: probe_duration_seconds{job="blackbox-http"} > 2 and probe_success{job="blackbox-http"} == 1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Сайт {{ $labels.instance }} отвечает дольше 2 с"

      - alert: CertExpiresSoon
        expr: probe_ssl_earliest_cert_expiry{job="blackbox-http"} - time() < 14 * 24 * 3600
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "Сертификат {{ $labels.instance }} истекает меньше чем через 14 дней"

      - alert: TargetDown
        expr: up == 0
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "Prometheus не может забрать метрики {{ $labels.job }} ({{ $labels.instance }})"
```

- `for: 1m` — один неудачный ответ не будит человека: нужна минута подряд.
- `severity` — метка для маршрутизации, `summary` — текст сообщения, `runbook_url` — что делать.
- `SiteSlow` срабатывает только для **живого** сайта (`and probe_success == 1`): упавший сайт тоже «отвечает» 5 секунд — до тайм-аута, и без этого условия мы получили бы два алерта вместо одного. Мы наткнулись на это при проверке стека: после остановки сайта `SiteSlow` ушёл в Pending.

### 2. Тесты для алертов

Алерты — это код, и у них есть unit-тесты. `prometheus/tests/site_test.yml` (фрагмент):

```yaml
tests:
  - interval: 15s
    input_series:
      - series: 'probe_success{job="blackbox-http", instance="http://site:8080/healthz", env="local"}'
        values: "1 1 1 1 0 0 0 0 0 0"
    alert_rule_test:
      # Сайт упал на 60-й секунде: через 30 с алерт ещё ждёт (for: 1m)
      - eval_time: 90s
        alertname: SiteDown
        exp_alerts: []
      - eval_time: 2m
        alertname: SiteDown
        exp_alerts:
          - exp_labels:
              severity: critical
              job: blackbox-http
              instance: http://site:8080/healthz
              env: local
```

```bash
docker run --rm -v "$PWD/prometheus:/p:ro" -w /p/tests --entrypoint promtool prom/prometheus:v3.16.0 test rules site_test.yml
# Processing test file: site_test.yml
#   SUCCESS
```

Поменяйте в правиле `for: 1m` на `for: 5m` и запустите снова — тест упадёт и покажет, какой алерт ожидался. Верните `1m`. Эти тесты гоняет джоб `monitoring` в CI.

### 3. Маршрутизация

`alertmanager/alertmanager.yml`:

```yaml
route:
  receiver: telegram
  group_by: [alertname, instance]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    # Предупреждения — не чаще раза в 12 часов, критичное — как в корне
    - matchers: ['severity="warning"']
      receiver: telegram
      repeat_interval: 12h

inhibit_rules:
  # Сайт лежит — не шлём заодно «медленно отвечает»
  - source_matchers: ['alertname="SiteDown"']
    target_matchers: ['alertname="SiteSlow"']
    equal: [instance]

receivers:
  - name: telegram
    telegram_configs:
      - bot_token_file: /etc/alertmanager/secrets/telegram_token
        chat_id_file: /etc/alertmanager/secrets/telegram_chat_id
        send_resolved: true
```

Проверка без отправки:

```bash
docker compose exec alertmanager amtool config routes --config.file=/etc/alertmanager/alertmanager.yml
# └── default-route  receiver: telegram
#     └── {severity="warning"}  receiver: telegram
docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml severity=critical alertname=SiteDown
# telegram
```

Чтобы слать критичное и предупреждения в разные чаты, заведите второй receiver (`telegram-warnings` со своим `chat_id_file`) и укажите его в маршруте `severity="warning"`.

### 4. Бот в Telegram

1. В Telegram откройте **@BotFather** → `/newbot` → имя и username бота. BotFather пришлёт токен вида `123456789:AA…`. **Это пароль**: не вставляйте его в чаты, issue и коммиты.
2. Напишите своему боту любое сообщение (или добавьте его в группу).
3. Узнайте id чата — в терминале, чтобы токен не попал в историю браузера:

    ```bash
    read -rs TG_TOKEN    # вставьте токен, Enter — на экране его не будет
    curl -s "https://api.telegram.org/bot${TG_TOKEN}/getUpdates" | jq '.result[].message.chat | {id, type}'
    ```

    У личного чата id положительный, у группы — отрицательный.
4. Положите значения в файлы вне Git и перезапустите Alertmanager:

    ```bash
    printf '%s' "$TG_TOKEN" > alertmanager/secrets/telegram_token && unset TG_TOKEN
    printf '%s' '<id чата>' > alertmanager/secrets/telegram_chat_id
    git status --short alertmanager/   # секретов в списке быть не должно: их скрывает alertmanager/.gitignore
    docker compose restart alertmanager
    ```

5. Пробный алерт:

    ```bash
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 \
      alert add TestAlert severity=warning instance=manual --annotation='summary="Проверка доставки"'
    ```

    Через `group_wait` (30 секунд) сообщение придёт в Telegram. Если нет — `docker compose logs alertmanager | grep -i telegram`: ошибка `Unauthorized` — неверный токен, `chat not found` — неверный id или вы не написали боту первым. В курсе мы проверили цепочку до Alertmanager (джоб `monitoring` в CI ждёт, пока `SiteDown` появится в его API), а доставку в Telegram проверяете вы со своим ботом.

### 5. Тишина на время работ

```bash
docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 \
  silence add alertname=TestAlert --comment="учения" --duration=10m
docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 silence query
```

Silence всегда с комментарием и сроком: забытая бессрочная тишина — частая причина «почему нам не пришёл алерт».

### 6. Бюджет ошибок как алерт

Для SLO 99,5 % из урока 1 «сжигание» бюджета считают так: `(1 - avg_over_time(probe_success{env="prod"}[1h])) / 0.005`. Значение 1 — тратим бюджет ровно с той скоростью, что он кончится за 30 дней; 14,4 — весь месячный бюджет сгорит за 2 дня. Алерт на быстрое сжигание (burn rate > 14,4 за час) будит дежурного, на медленное (> 1 за сутки) — создаёт задачу. Это подход из SRE Workbook, его спрашивают на собеседованиях уровня middle.

!!! warning "Частые ошибки"
    - **Алерт без `for`.** Срабатывает на каждый одиночный сбой проверки — ночью приходит 10 сообщений «упал/поднялся».
    - **Алерт на причину, а не на симптом.** «CPU 90 %» — не повод будить человека, если пользователи не страдают. Будим по симптомам (сайт недоступен, ошибки, задержка), причины — на дашборд.
    - **Токен в `alertmanager.yml` в Git.** Используйте `bot_token_file`, а сам файл — в `.gitignore`. Если токен утёк — `/revoke` у BotFather и новый токен.
    - **Нет `send_resolved`.** Дежурный не знает, что всё уже само починилось.

## Квиз

<div class="dp-quiz" data-quiz="m11-06"></div>

## На собеседовании

??? question "Что такое хороший алерт?"
    **Хороший ответ.** Срочный (нужно действовать сейчас), действенный (понятно, что делать, есть runbook), основан на симптоме, который чувствуют пользователи или SLO, с разумным `for` и порогом, без дублей (группировка, inhibit), с понятным текстом: что, где, насколько плохо, ссылка на дашборд. Всё, что не требует немедленного действия, — тикет или дашборд, а не звонок. Регулярно разбирать шумные алерты и удалять бесполезные.

??? question "Как настроить в Alertmanager, чтобы одни алерты шли в один канал, а другие — в другой?"
    **Хороший ответ.** Через дерево `route`: корневой маршрут с receiver по умолчанию и дочерние маршруты с `matchers` по меткам (`severity="critical"` → PagerDuty или телефон, `severity="warning"` → чат, `team="db"` → канал DBA). Порядок важен: срабатывает первый подходящий маршрут, `continue: true` позволяет идти дальше и отправить в несколько мест. Метки ставятся в правилах Prometheus. Проверяют командой `amtool config routes test`.

??? question "Как устроен on-call? Сколько алертов в неделю нормально?"
    **Хороший ответ.** Ротация дежурных (неделя, основной и запасной), эскалация, если не ответили, runbook для каждого алерта, постмортем после инцидента. Нормой считается несколько срабатываний за смену, каждое — действенное; в Google SRE ориентир — не больше двух инцидентов за 12-часовую смену, иначе нельзя нормально разобрать каждый. Если алертов больше — убирать шум, чинить причины и пересматривать пороги, а не терпеть.

<div class="dp-done" data-id="m11-06"></div>

**Источники:** [Alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/), [Unit-тесты правил](https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/), [Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/), [Конфигурация Alertmanager и telegram_config](https://prometheus.io/docs/alerting/latest/configuration/), [Telegram Bot API: getUpdates](https://core.telegram.org/bots/api#getupdates), [SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/), [Google SRE: Being On-Call](https://sre.google/sre-book/being-on-call/), [My Philosophy on Alerting](https://docs.google.com/document/d/199PqyG3UsyXlwieHaqbGiWVa8eMWi8zzAn0YfcApr8Q/edit).
