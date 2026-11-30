# 🐳 M6 · Docker и Compose

<span class="dp-chip">⏱ 40 ч</span> <span class="dp-chip">📅 недели 10–11</span> <span class="dp-chip">💸 0 ₽ (Docker Desktop или Docker в WSL2)</span> <span class="dp-chip">🎤 Docker: 45 вопросов в банке</span>

Docker упоминается в 80 % вакансий из нашей выборки hh.ru. В этом модуле вы разберётесь, что такое контейнер на уровне ядра, научитесь писать быстрые и безопасные Dockerfile, хранить данные в томах, связывать сервисы сетями и Compose, собирать маленький образ своего сайта и публиковать его в реестр.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Контейнеры и первый запуск](01-konteynery.md) | 5 ч | run, logs, exec, коды 137/143 | 🐳 Угадай docker-команду |
| [2. Образы, слои, Dockerfile](02-obrazy-i-dockerfile.md) | 7 ч | кэш, CMD vs ENTRYPOINT | — |
| [3. Тома и данные](03-toma-i-dannye.md) | 5 ч | PostgreSQL с томом, бэкап | — |
| [4. Сети Docker](04-seti-docker.md) | 5 ч | DNS, 127.0.0.1 vs 0.0.0.0 | — |
| [5. Docker Compose](05-docker-compose.md) | 7 ч | nginx + app + PostgreSQL | — |
| [6. Multi-stage и безопасность](06-multi-stage-i-bezopasnost.md) | 5 ч | образ сайта 22 МБ, trivy, hadolint | — |
| [7. Реестры: GHCR и Cloud.ru](07-reestry-obrazov.md) | 3 ч | push 0.6.0 | — |
| [8. Квест «Контейнеры живы, а сайт — нет»](08-kvest-incident.md) | 3 ч | compose, сети, тома | +100 XP |

```mermaid
flowchart LR
  A["контейнер"] --> B["Dockerfile"] --> C["тома"] --> D["сети"] --> E["Compose"] --> F["multi-stage + trivy"] --> G["реестр"] --> H((Квест))
```

!!! success "Веха портфолио-проекта"
    Dockerfile сайта (multi-stage, non-root, меньше 50 МБ, trivy без CRITICAL), `compose.yaml` и образ `0.6.0` в GHCR. Подробно — в [уроке 8](08-kvest-incident.md#-веха-проекта-m6).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m6"></div>

## Чек-лист модуля

- [ ] Сданы 8 квизов (каждый от 70 %)
- [ ] Выиграна игра «Угадай docker-команду»
- [ ] Стек nginx + app + PostgreSQL поднимается одной командой, данные переживают пересоздание
- [ ] Образ сайта меньше 50 МБ, без CRITICAL, опубликован в GHCR
- [ ] Квест решён, постмортем записан
