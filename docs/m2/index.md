# 🐍 M2 · Bash и Python

<span class="dp-chip">⏱ 30 ч</span> <span class="dp-chip">📅 недели 4–5</span> <span class="dp-chip">💸 0 ₽, всё локально в WSL2</span> <span class="dp-chip">🎮 2 мини-игры · квест</span>

DevOps — это автоматизация. Всё, что делается руками дважды, на третий раз превращается в скрипт. Bash склеивает команды Linux из M1, Python берёт на себя логику, JSON, HTTP и тесты. Цель модуля — писать скрипты, которые не врут: падают при ошибке, не ломают систему при повторном запуске и проверены тестами в CI.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Первый скрипт Bash](01-pervyi-skript.md) | 4 ч | WSL2 | 💲 Что выведет Bash? |
| [2. Условия, циклы и функции](02-usloviya-cikly-funkcii.md) | 5 ч | WSL2 | — |
| [3. Bash в бою: аргументы, trap, расписание](03-bash-v-boyu.md) | 5 ч | WSL2, systemd timer | — |
| [4. Python: основы и окружение](04-python-osnovy.md) | 5 ч | WSL2, VS Code | 🐍 Что выведет Python? |
| [5. Python-автоматизация](05-python-avtomatizaciya.md) | 5 ч | health-check сайта | — |
| [6. pytest и веха проекта](06-pytest-i-veha.md) | 4 ч | репозиторий DevOps-MyPath | +100 XP |
| [7. Квест «Бэкап, которого не было»](07-kvest-incident.md) | 2 ч | WSL2 | +100 XP |

```mermaid
flowchart LR
  A["Первый скрипт<br>$?, кавычки, set -e"] --> B["if / for / функции"] --> C["getopts, trap,<br>cron и timer"] --> D["Python, venv"] --> E["JSON, HTTP,<br>subprocess"] --> F((pytest + веха)) --> G((Квест))
```

!!! success "Веха портфолио-проекта"
    В репозитории `DevOps-MyPath` появляются `tools/quizlib.py`, `tests/` с тестами pytest, цель `make test` и шаг `pytest` в GitHub Actions. Ещё один скрипт из уроков ляжет в `scripts/`. Подробно — в [уроке 6](06-pytest-i-veha.md#-веха-проекта-m2).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m2"></div>

## Чек-лист модуля

- [ ] Сданы 7 квизов (каждый от 70 %)
- [ ] Выиграны мини-игры «Что выведет Bash?» и «Что выведет Python?»
- [ ] Все свои скрипты проходят `shellcheck`
- [ ] `make test` зелёный, pytest бежит в CI
- [ ] Квест решён, постмортем записан в `notes/`
