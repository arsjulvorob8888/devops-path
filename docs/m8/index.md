# ☁️ M8 · Облака РФ и Terraform

<span class="dp-chip">⏱ 55 ч</span> <span class="dp-chip">📅 недели 14–16</span> <span class="dp-chip">💸 0 ₽ без облака, ≈ 5 ₽ за прогон лабы в Cloud.ru</span> <span class="dp-chip">🎤 Terraform: 30 вопросов, облака: 11 в банке</span>

Terraform упоминается в 35 % вакансий нашей выборки hh.ru, Yandex Cloud — в 13 %. В этом модуле вы спроектируете облачную сеть, научитесь описывать её в Terraform, хранить state в Object Storage, писать модули и тесты, а в конце поднимете бастион и зеркало сайта в Cloud.ru Evolution одной командой — и одной же удалите.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Облачная сеть](01-oblachnaya-set.md) | 6 ч | проект сети, правила SG | 🧮 Подсети (повтор) |
| [2. Cloud.ru Evolution](02-cloudru-evolution.md) | 5 ч | проект, сервисный аккаунт, ключи, бюджет | — |
| [3. Terraform: основы](03-terraform-osnovy.md) | 7 ч | установка, зеркала, init → apply | — |
| [4. State и backend](04-state-i-backend.md) | 7 ч | S3 backend в Docker, блокировка | — |
| [5. Переменные и циклы](05-peremennye-i-cikly.md) | 6 ч | validation, for_each, count, sensitive | 🏗 Угадай команду Terraform |
| [6. Модули](06-moduli.md) | 6 ч | модуль сети, версия из Git | — |
| [7. Лаба в Cloud.ru](07-laba-terraform-cloudru.md) | 8 ч | infra/: validate, test, apply, destroy | +50 XP |
| [8. Импорт, дрейф, OpenTofu](08-import-dreyf-i-praktiki.md) | 5 ч | import, refresh-only, workspaces | — |
| [9. Квест «plan хочет пересоздать всё»](09-kvest-incident.md) | 5 ч | count → for_each, moved | +100 XP |

```mermaid
flowchart LR
  A["сеть"] --> B["Cloud.ru"] --> C["Terraform"] --> D["state"] --> E["переменные"] --> F["модули"] --> G["лаба"] --> H["импорт, дрейф"] --> I((Квест))
```

!!! success "Веха портфолио-проекта"
    Каталог `infra/` в Terraform: сеть, группы безопасности, бастион и зеркало сайта в Cloud.ru, remote state в Object Storage, `terraform test` в CI, повторный plan — `No changes`. Подробно — в [уроке 9](09-kvest-incident.md#-веха-проекта-m8).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m8"></div>

## Чек-лист модуля

- [ ] Сданы 9 квизов (каждый от 70 %)
- [ ] Выиграна игра «Угадай команду Terraform»
- [ ] `terraform validate` и `terraform test` для `infra/` проходят локально и в CI
- [ ] State в Object Storage с версионированием и блокировкой
- [ ] Лаба: apply → plan «No changes» → destroy, ресурсы удалены
- [ ] Квест решён, постмортем записан
