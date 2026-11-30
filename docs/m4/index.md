# 🌿 M4 · Git в команде

<span class="dp-chip">⏱ 20 ч</span> <span class="dp-chip">📅 недели 7–8</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 Git: 15 вопросов в банке + смежные из CI/CD</span>

В M0 вы научились коммитить. Теперь — работать с Git так, как в команде: ветки и конфликты, merge и rebase, Pull Request с ревью и обязательным CI, отмена ошибок без вреда коллегам, версии, теги, релизы и зеркало в GitLab. GitLab CI упоминается в 65 % вакансий из нашей выборки hh.ru, а работа через PR — норма в любой команде.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Как устроен Git изнутри](01-kak-ustroen-git.md) | 4 ч | `.git` руками | — |
| [2. Ветки, merge, rebase, конфликты](02-vetki-merge-rebase.md) | 5 ч | конфликт и rebase | 🌿 Угадай git-команду |
| [3. PR/MR, ревью, стратегии ветвления](03-pr-i-revyu.md) | 4 ч | шаблон PR, ruleset | — |
| [4. Отмена изменений, reflog, hooks](04-otmena-i-hooks.md) | 3 ч | revert, reflog, pre-commit | — |
| [5. SemVer, релизы, зеркало GitLab](05-semver-relizy-gitlab.md) | 2 ч | CHANGELOG, v0.4.0 | — |
| [6. Квест «Кто сломал main?»](06-kvest-incident.md) | 2 ч | bisect, revert, reflog | +100 XP |

```mermaid
flowchart LR
  A["Коммиты, HEAD, ветки"] --> B["merge / rebase"] --> C["PR + ревью + CI"] --> D["revert, reflog"] --> E["SemVer, релиз"] --> F((Квест))
```

!!! success "Веха портфолио-проекта"
    Защищённый `main`, шаблон PR и смерженные PR с зелёным CI, `CHANGELOG.md`, тег и релиз `v0.4.0`. Подробно — в [уроке 6](06-kvest-incident.md#-веха-проекта-m4).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m4"></div>

## Чек-лист модуля

- [ ] Сданы 6 квизов (каждый от 70 %)
- [ ] Выиграна мини-игра «Угадай git-команду»
- [ ] Пройдены разделы «Основы» и «Продвинутые» в Learn Git Branching
- [ ] В репозитории есть PR, CHANGELOG и релиз `v0.4.0`
- [ ] Квест решён, постмортем записан
