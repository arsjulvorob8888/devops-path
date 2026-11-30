# 📈 M11 · Мониторинг

<span class="dp-chip">⏱ 35 ч</span> <span class="dp-chip">📅 недели 22–23</span> <span class="dp-chip">💸 0 ₽ (стек в Docker Compose)</span> <span class="dp-chip">🎤 мониторинг и логи: вопросы с ответами в каждом уроке</span>

Prometheus и Grafana упоминаются в 62 % и 59 % вакансий нашей выборки hh.ru. Сайт уже собирается в CI, едет в Docker и Kubernetes — осталось узнавать о проблемах раньше пользователей. В модуле вы поднимете стек Prometheus + Alertmanager + Grafana + Loki в Docker Compose, настроите проверки сайта снаружи, дашборд как код, логи nginx и алерт в Telegram, а CI будет проверять, что алерт действительно срабатывает.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Наблюдаемость, SLI и SLO](01-nablyudaemost-i-slo.md) | 4 ч | золотые сигналы, бюджет ошибок, свой SLO | — |
| [2. Prometheus и PromQL](02-prometheus-i-promql.md) | 6 ч | стек в Compose, rate, histogram_quantile, кардинальность | — |
| [3. blackbox и uptime](03-blackbox-i-uptime.md) | 5 ч | проверки /healthz и прода, сертификат, SLI | — |
| [4. Grafana](04-grafana.md) | 5 ч | provisioning, дашборд в Git, Explore | — |
| [5. Логи: Loki и Alloy](05-logi-loki.md) | 5 ч | логи nginx, LogQL, pattern, метрики из логов | — |
| [6. Алерты и Telegram](06-alerty-telegram.md) | 5 ч | правила и тесты, маршруты, бот, silence | — |
| [7. Квест «тишина в Telegram»](07-kvest-incident.md) | 5 ч | шаблон, for, матчер маршрута | +100 XP |

```mermaid
flowchart LR
  A["SLO"] --> B["Prometheus"] --> C["blackbox"] --> D["Grafana"] --> E["Loki"] --> F["алерты + Telegram"] --> G((Квест))
```

!!! success "Веха портфолио-проекта"
    Healthcheck, uptime, алерт в Telegram: каталог `monitoring/` со стеком в Compose, проверки `/healthz` и прода, дашборд «Сайт devops-path» из provisioning, правила с unit-тестами и бот в Telegram. Джоб `monitoring` в CI поднимает стек, останавливает сайт и ждёт алерт `SiteDown`. Подробно — в [уроке 7](07-kvest-incident.md#-веха-проекта-m11).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m11"></div>

## Чек-лист модуля

- [ ] Сданы 7 квизов (каждый от 70 %)
- [ ] Записан SLO сайта и посчитан бюджет ошибок
- [ ] Стек поднят, в Targets все цели UP
- [ ] Дашборд изменён через JSON в Git
- [ ] Найдены 404 в логах через LogQL
- [ ] Пробный алерт и `SiteDown` пришли в Telegram
- [ ] Квест решён, постмортем записан
