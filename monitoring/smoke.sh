#!/usr/bin/env bash
# Проверка стека мониторинга: bash smoke.sh (после docker compose up -d --build)
# Последний шаг останавливает сайт и ждёт алерт SiteDown — потом: docker compose start site
set -euo pipefail
SITE="http://127.0.0.1:${SITE_PORT:-8080}"
PROM=http://127.0.0.1:9090 AM=http://127.0.0.1:9093 LOKI=http://127.0.0.1:3100 GRAFANA=http://127.0.0.1:3000

q() { curl -fsS --get "$PROM/api/v1/query" --data-urlencode "query=$1" | jq -r '.data.result[0].value[1] // "нет"'; }
wait_for() {  # wait_for <секунд> <команда…>
  local t=$1; shift
  for _ in $(seq 1 $((t / 5))); do "$@" >/dev/null 2>&1 && return 0; sleep 5; done
  "$@"
}

site_up() { [ "$(q 'probe_success{instance="http://site:8080/healthz"}')" = 1 ]; }
wait_for 120 site_up && echo "✅ blackbox: сайт в контейнере отвечает 2xx"
echo "   цели Prometheus в состоянии up: $(q 'count(up == 1)') из $(q 'count(up)')"
if [ "$(q 'probe_success{env="prod"}')" = 1 ]; then echo "✅ blackbox: прод на Render отвечает 2xx"
else echo "⚠️  прод на Render недоступен из этой сети (проверьте DNS в контейнерах) — не считаем ошибкой"; fi

for _ in 1 2 3; do curl -s -o /dev/null "$SITE/no-such-page" || true; done
logs_404() { [ "$(curl -fsS --get "$LOKI/loki/api/v1/query" --data-urlencode 'query=sum(count_over_time({service="site"} |= "\" 404 " [5m]))' | jq -r '.data.result[0].value[1] // 0')" -ge 3 ]; }
wait_for 90 logs_404 && echo "✅ Loki: ответы 404 видны в логах nginx"

grafana_ok() { curl -fsS "$GRAFANA/api/dashboards/uid/devops-path-site" | jq -e '.dashboard.title == "Сайт devops-path"'; }
wait_for 60 grafana_ok && echo "✅ Grafana: дашборд «Сайт devops-path» загружен из provisioning"

docker compose stop site >/dev/null 2>&1
alert_fired() { curl -fsS --get "$AM/api/v2/alerts" --data-urlencode 'filter=alertname="SiteDown"' | jq -e 'map(select(.labels.instance == "http://site:8080/healthz")) | length > 0'; }
wait_for 180 alert_fired && echo "✅ Alertmanager: алерт SiteDown получен (сайт остановлен)"
echo "🎉 Стек работает. Верните сайт: docker compose start site"
