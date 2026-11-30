# Мониторинг сайта devops-path (M11)

Стек для учебного стенда: сайт в контейнере, Prometheus, blackbox_exporter, node_exporter, Alertmanager с отправкой в Telegram, Loki и Alloy для логов, Grafana с готовым дашбордом. Разбор — в [M11](https://devops-path-f3e3.onrender.com/m11/).

```bash
cd monitoring
# секреты — см. alertmanager/secrets/README.md
docker compose up -d --build --wait
bash smoke.sh               # метрики, логи, дашборд, алерт SiteDown
docker compose start site   # smoke.sh останавливает сайт, чтобы проверить алерт
```

| Сервис | Адрес | Что смотреть |
|---|---|---|
| Сайт | http://127.0.0.1:8080 | порт меняется переменной `SITE_PORT` |
| Prometheus | http://127.0.0.1:9090 | Status → Targets, Alerts |
| Alertmanager | http://127.0.0.1:9093 | активные алерты, silences |
| Grafana | http://127.0.0.1:3000 | дашборд «Сайт devops-path», вход admin + пароль из секрета |
| Loki | http://127.0.0.1:3100/ready | API логов, смотреть через Grafana → Explore |

Проверки без запуска стека:

```bash
docker run --rm -v "$PWD/prometheus:/etc/prometheus:ro" --entrypoint promtool prom/prometheus:v3.16.0 check config /etc/prometheus/prometheus.yml
docker run --rm -v "$PWD/prometheus:/p:ro" -w /p/tests --entrypoint promtool prom/prometheus:v3.16.0 test rules site_test.yml
docker run --rm -v "$PWD/alertmanager:/etc/alertmanager:ro" --entrypoint amtool prom/alertmanager:v0.35.1 check-config /etc/alertmanager/alertmanager.yml
```

Эти же шаги выполняет джоб `monitoring` в `.github/workflows/ci.yml`.
