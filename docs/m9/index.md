# 🅰️ M9 · Ansible

<span class="dp-chip">⏱ 30 ч</span> <span class="dp-chip">📅 недели 17–18</span> <span class="dp-chip">💸 0 ₽ (стенд в Docker), ≈ 3 ₽ за прогон на ВМ Cloud.ru</span> <span class="dp-chip">🎤 Ansible: 23 вопроса в банке</span>

Ansible упоминается в 64 % вакансий нашей выборки hh.ru. Terraform из M8 создаёт серверы, Ansible их настраивает. В этом модуле вы поднимете стенд из двух «серверов» в Docker, напишете плейбуки и роль, спрячете секреты в Vault и добавите в CI автотест: роль катится на чистые контейнеры дважды, и второй прогон обязан дать `changed=0`.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Основы и инвентарь](01-osnovy-i-inventory.md) | 4 ч | стенд из двух контейнеров, ad-hoc | — |
| [2. Плейбуки](02-pleybuki.md) | 5 ч | check/diff, теги, serial, raw/command/shell | — |
| [3. Переменные, шаблоны, handlers](03-peremennye-shablony-handlers.md) | 5 ч | Jinja2, loop и when, отладка | — |
| [4. Роли и идемпотентность](04-roli.md) | 6 ч | роль web, коллекции, ansible-lint | 🅰️ Угадай команду Ansible |
| [5. Vault и секреты](05-vault.md) | 3 ч | encrypt, encrypt_string, vault-id, no_log | — |
| [6. Лаба: роль web](06-laba-rol-web.md) | 4 ч | деплой сайта, ufw, джоб ansible в CI | +50 XP |
| [7. Квест «старая версия»](07-kvest-incident.md) | 3 ч | vars vs defaults, shell → template, Vault | +100 XP |

```mermaid
flowchart LR
  A["инвентарь"] --> B["плейбуки"] --> C["переменные, шаблоны"] --> D["роли"] --> E["Vault"] --> F["лаба + CI"] --> G((Квест))
```

!!! success "Веха портфолио-проекта"
    Каталог `ansible/` с ролью `web`: nginx, заголовки безопасности, `/healthz`, деплой собранного сайта, ufw на ВМ. ansible-lint с профилем `production` и джоб CI с проверкой идемпотентности. Подробно — в [уроке 7](07-kvest-incident.md#-веха-проекта-m9).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m9"></div>

## Чек-лист модуля

- [ ] Сданы 7 квизов (каждый от 70 %)
- [ ] Выиграна игра «Угадай команду Ansible»
- [ ] Стенд: `ansible web -m ping` → pong на двух хостах
- [ ] Роль `web` проходит ansible-lint, второй прогон — `changed=0`
- [ ] Секреты зашифрованы Vault, пароль не в репозитории
- [ ] Квест решён, постмортем записан
