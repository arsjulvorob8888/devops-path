# 🛡️ M5 · Nginx, HTTPS, PostgreSQL

<span class="dp-chip">⏱ 30 ч</span> <span class="dp-chip">📅 недели 8–9</span> <span class="dp-chip">💸 0 ₽ (ВМ Cloud.ru для настоящего сертификата по желанию ≈ 1 ₽/ч)</span> <span class="dp-chip">🎤 Сети и БД: вопросы из банка</span>

Веб-стек, который DevOps-инженер видит каждый день: nginx как веб-сервер и обратный прокси, HTTPS с автоматическими сертификатами и заголовками безопасности, PostgreSQL — роли, доступ, бэкапы и медленные запросы. В конце модуля вы по коду ответа сразу понимаете, на каком слое искать причину.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Nginx: server и location](01-nginx-osnovy.md) | 5 ч | свой сайт, логи, 403 | 🚦 Какой код ответа? |
| [2. Reverse proxy и балансировка](02-reverse-proxy.md) | 5 ч | upstream, 502 и 504 | — |
| [3. HTTPS в nginx](03-https-v-nginx.md) | 5 ч | TLS, редирект, заголовки | — |
| [4. PostgreSQL: роли и права](04-postgresql-osnovy.md) | 6 ч | psql, GRANT, SQL | 🐘 Угадай команду psql/SQL |
| [5. PostgreSQL в эксплуатации](05-postgresql-ekspluatatsiya.md) | 5 ч | pg_hba, бэкап, EXPLAIN | — |
| [6. Квест «403, 502 и 500»](06-kvest-incident.md) | 4 ч | error.log, ss, роли | +100 XP |

```mermaid
flowchart LR
  A["nginx: сайт"] --> B["reverse proxy"] --> C["HTTPS"] --> D["PostgreSQL: роли"] --> E["бэкапы, индексы"] --> F((Квест))
```

!!! success "Веха портфолио-проекта"
    `nginx/devops-path.conf` с HTTPS и заголовками безопасности, `scripts/pg_backup.sh` с ротацией и проверкой, заметки о веб-стеке. Подробно — в [уроке 6](06-kvest-incident.md#-веха-проекта-m5).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m5"></div>

## Чек-лист модуля

- [ ] Сданы 6 квизов (каждый от 70 %)
- [ ] Выиграны игры «Какой код ответа?» и «Угадай команду psql/SQL»
- [ ] Сайт отдаётся по HTTPS с редиректом и заголовками
- [ ] Бэкап базы сделан **и восстановлен** в тестовую базу
- [ ] Квест решён, постмортем записан
