# 7. Квест-инцидент «Сайт лежал 40 минут, а в Telegram — тишина»

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, нужен только Docker</span>

!!! danger "Понедельник, 09:15. Сообщение от руководителя"
    «В воскресенье магазин лежал 40 минут, о падении узнали от клиентов. Мониторинг же настроен — почему бот молчал? Разберитесь до обеда.» Задачи: правила проходят `promtool check rules`, `SiteDown` срабатывает через минуту-другую после падения, критичный алерт уходит в Telegram.

## Подготовка (5 мин)

Нужен только Docker: проверки идут в контейнерах `promtool` и `amtool` тех же версий, что в стеке. Сервер и бот не нужны, токен в квесте — заглушка.

```bash
# Квест M11: создаёт ~/quest-m11 с «тихим» мониторингом
set -e
Q=~/quest-m11; rm -rf "$Q"; mkdir -p "$Q"/{rules,secrets,.quest-tests}; cd "$Q"
printf '%s' '0:quest-dummy-token' > secrets/telegram_token
printf '%s' '1' > secrets/telegram_chat_id
cat > rules/site.yml <<'YML'
groups:
  - name: site-alerts
    rules:
      - alert: SiteDown
        expr: probe_success{job="blackbox-http"} == 0
        for: 30m
        labels:
          severity: critical
        annotations:
          summary: "Сайт {{ $labels.instance } недоступен"
YML
cat > alertmanager.yml <<'YML'
route:
  receiver: blackhole
  group_by: [alertname, instance]
  routes:
    - matchers: ['severity="Critical"']
      receiver: telegram

receivers:
  - name: blackhole
  - name: telegram
    telegram_configs:
      - bot_token_file: /q/secrets/telegram_token
        chat_id_file: /q/secrets/telegram_chat_id
        send_resolved: true
YML
cat > .quest-tests/site_test.yml <<'YML'
rule_files:
  - ../rules/site.yml
evaluation_interval: 15s
tests:
  - interval: 15s
    input_series:
      - series: 'probe_success{job="blackbox-http", instance="https://shop.example/"}'
        values: "1 1 1 1 0 0 0 0 0 0 0 0"
    alert_rule_test:
      - eval_time: 2m30s
        alertname: SiteDown
        exp_alerts:
          - exp_labels:
              severity: critical
              job: blackbox-http
              instance: https://shop.example/
            exp_annotations:
              summary: "Сайт https://shop.example/ недоступен"
YML
cat > .quest-check <<'CHK'
#!/usr/bin/env bash
cd ~/quest-m11 || exit 1
P="docker run --rm -v $HOME/quest-m11:/q:ro -w /q --entrypoint promtool prom/prometheus:v3.16.0"
A="docker run --rm -v $HOME/quest-m11:/q:ro --entrypoint amtool prom/alertmanager:v0.35.1"
ok=1
if $P check rules rules/site.yml > /tmp/qm11-1.log 2>&1; then echo "✅ rules/site.yml проходит promtool check rules"
else echo "❌ promtool check rules: $(tail -1 /tmp/qm11-1.log)"; ok=0; fi
if [ $ok = 1 ] && (cd .quest-tests && $P test rules /q/.quest-tests/site_test.yml) > /tmp/qm11-2.log 2>&1; then echo "✅ SiteDown срабатывает через минуту-другую после падения, а не через полчаса"
else echo "❌ Тест алерта не проходит: сайт лежит 1,5 минуты, а SiteDown ещё не Firing (подробности: /tmp/qm11-2.log)"; ok=0; fi
r=$($A config routes test --config.file=/q/alertmanager.yml severity=critical alertname=SiteDown 2>/dev/null | tail -1)
if [ "$r" = telegram ]; then echo "✅ Критичный алерт уходит в receiver telegram"
else echo "❌ Критичный алерт уходит в «${r:-?}», а не в telegram"; ok=0; fi
[ $ok = 1 ] && echo "🎉 Мониторинг снова говорит. Квест пройден!" || echo "Ещё не всё 🙂"
CHK
chmod +x .quest-check
echo "Готово: cd ~/quest-m11 && ./.quest-check"
```

```bash
cd ~/quest-m11
cat rules/site.yml alertmanager.yml
./.quest-check
```

Чините `rules/site.yml` и `alertmanager.yml`, после каждой правки запускайте `./.quest-check`. Ошибок три.

## Подсказки

??? tip "Подсказка 1: правила не загружаются"
    Что пишет `promtool check rules`? Шаблоны Go в аннотациях открываются `{{` и закрываются `}}`. Если правила не загрузились, Prometheus работает со старыми — или вообще без них.

??? tip "Подсказка 2: алерт опаздывает"
    Сайт лежит 1,5 минуты, тест ждёт Firing. Через сколько алерт перейдёт из Pending в Firing при текущих настройках? Урок 6, `for`.

??? tip "Подсказка 3: алерт есть, а сообщения нет"
    `docker run --rm -v "$HOME/quest-m11:/q:ro" --entrypoint amtool prom/alertmanager:v0.35.1 config routes test --config.file=/q/alertmanager.yml severity=critical alertname=SiteDown` — куда уходит алерт? Сравните матчер маршрута со значением метки в правиле, буква в букву.

??? success "Разбор (откройте после попытки)"
    В `rules/site.yml`:

    ```yaml
            for: 1m                                          # было 30m — алерт ждал полчаса
            ...
              summary: "Сайт {{ $labels.instance }} недоступен"   # было «}» вместо «}}»
    ```

    В `alertmanager.yml`:

    ```yaml
        - matchers: ['severity="critical"']                  # было "Critical" — метки чувствительны к регистру
    ```

    ```bash
    ./.quest-check     # 🎉 Мониторинг снова говорит. Квест пройден!
    ```

    Почему так. Ошибка в шаблоне — Prometheus отказывается загружать файл правил целиком (при `/-/reload` он оставит старые правила и напишет ошибку в лог, а при старте не запустится). `for: 30m` — каждое падение короче получаса вообще не превращается в алерт. Матчер `severity="Critical"` не совпал с `critical`, и алерты ушли в маршрут по умолчанию — в receiver `blackhole` без настроек, то есть никуда. Ни одна из ошибок не видна, пока сайт работает: мониторинг надо тестировать так же, как код. Профилактика: `promtool check rules` и `promtool test rules` в CI, `amtool config routes test` для каждого маршрута, корневой receiver — не «чёрная дыра», а реальный канал, и регулярные «учения» — пробный алерт через `amtool alert add`.

<div class="dp-done" data-id="m11-quest" data-xp="100" data-label="Квест «тишина в Telegram» пройден"></div>

## 🏁 Веха проекта M11

!!! success "Healthcheck, uptime, алерт в Telegram"
    1. Каталог `monitoring/` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/tree/main/monitoring): Prometheus, blackbox-проверки `/healthz` локального сайта и прода, node_exporter, Alertmanager, Loki и Alloy, Grafana с дашбордом из provisioning.
    2. Правила `SiteDown`, `SiteSlow`, `CertExpiresSoon`, `TargetDown` и recording rule SLI; unit-тесты `promtool test rules`.
    3. Бот в Telegram: токен и id чата — в файлах вне Git; пробный алерт пришёл, и после `docker compose stop site` пришёл `SiteDown`, а после `start` — resolved.
    4. Джоб `monitoring` в CI: promtool, amtool, стек в Compose и `smoke.sh` до алерта `SiteDown`.
    5. `notes/slo.md` из урока 1 с фактическим SLI за неделю (`avg_over_time(probe_success{env="prod"}[7d])`). README и CHANGELOG, тег `v0.11.0`.

<div class="dp-done" data-id="m11-milestone" data-xp="100" data-label="Веха M11: healthcheck, uptime, алерт в Telegram"></div>

## Постмортем (15 мин)

`notes/postmortem-m11.md` в формате blameless: хронология (когда упало, когда узнали, когда починили), почему мониторинг молчал (три причины), что сделали, что изменим (тесты в CI, учения раз в месяц), сколько бюджета ошибок SLO 99,5 % съели 40 минут простоя (40 из 216 минут — почти 19 %).

## Уборка

```bash
rm -rf ~/quest-m11
cd devops-path/monitoring && docker compose down      # стек; данные останутся в томах
docker compose down -v                                # если не нужны и данные
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m11-07"></div>

## На собеседовании

??? question "Как сделать Prometheus отказоустойчивым и хранить метрики долго?"
    **Хороший ответ.** Prometheus — один узел с локальной TSDB, поэтому для HA запускают два одинаковых экземпляра, которые собирают одни и те же цели, а Alertmanager — кластером из трёх (они договариваются по gossip и не шлют дубли). Для долгого хранения и общего запроса по нескольким Prometheus — remote_write или sidecar в Thanos, Grafana Mimir, VictoriaMetrics, Cortex; данные лежат в объектном хранилище, запросы идут через общий query-слой с дедупликацией.

??? question "Что такое DORA-метрики?"
    **Хороший ответ.** Четыре метрики эффективности доставки из исследований DORA: частота деплоев, время от коммита до прода (lead time for changes), доля изменений, вызвавших сбой (change failure rate), и время восстановления после сбоя (time to restore, в новых отчётах — failed deployment recovery time). Первые две — про скорость, последние — про стабильность; лучшие команды хороши в обеих. Мониторинг и алерты напрямую влияют на время восстановления.

??? question "Как вы проводите разбор инцидента?"
    **Хороший ответ.** Сначала восстановить сервис, потом разбираться. Постмортем в формате blameless — ищем причины в процессах и системах, а не виноватых: хронология с метками времени, влияние на пользователей и SLO, корневые и способствующие причины (5 почему), что сработало и что нет в обнаружении и реакции, задачи с владельцами и сроками. Документ открыт команде, задачи отслеживаются до закрытия.

<div class="dp-done" data-id="m11-07"></div>

**Источники:** [promtool: check и test](https://prometheus.io/docs/prometheus/latest/command-line/promtool/), [Шаблоны в алертах](https://prometheus.io/docs/prometheus/latest/configuration/template_examples/), [Маршрутизация Alertmanager](https://prometheus.io/docs/alerting/latest/configuration/#route), [Высокая доступность Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/#high-availability), [Thanos](https://thanos.io/tip/thanos/getting-started.md/), [DORA: метрики доставки](https://dora.dev/guides/dora-metrics-four-keys/), [Google SRE: Postmortem Culture](https://sre.google/sre-book/postmortem-culture/).
