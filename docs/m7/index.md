# ⚙️ M7 · CI/CD

<span class="dp-chip">⏱ 40 ч</span> <span class="dp-chip">📅 недели 12–13</span> <span class="dp-chip">💸 0 ₽ (GitHub Actions для публичного репозитория, свой GitLab Runner)</span> <span class="dp-chip">🎤 CI/CD: 29 вопросов в банке</span>

CI/CD упоминается в 91 % вакансий из нашей выборки hh.ru, GitLab CI — в 65 %. В этом модуле вы превратите проверки сайта курса в настоящий пайплайн: линтеры, тесты, сборка и сканирование Docker-образа, публикация в GHCR, деплой на Render с заголовками безопасности. Повторите то же в GitLab CI на своём раннере и научитесь защищать пайплайн от утечек секретов.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. CI/CD и пайплайн](01-osnovy-ci-cd.md) | 4 ч | разбор CI курса, сломать сборку в PR | — |
| [2. GitHub Actions](02-github-actions.md) | 7 ч | матрица, кэш, артефакты, actionlint | — |
| [3. Образ в CI и GHCR](03-obraz-v-ci.md) | 5 ч | buildx, smoke-тест, trivy, тег v0.7.0 | — |
| [4. Секреты и безопасность CI](04-sekrety-i-bezopasnost-ci.md) | 5 ч | environment, инъекция, SHA, gitleaks | — |
| [5. GitLab CI](05-gitlab-ci.md) | 6 ч | stages, rules, extends, Pages | ⚙️ Угадай строку CI |
| [6. Свой GitLab Runner](06-svoy-gitlab-runner.md) | 4 ч | раннер в Docker, теги | — |
| [7. Деплой и заголовки](07-deploy-i-zagolovki.md) | 5 ч | CSP, render.yaml, откат | — |
| [8. Квест «Пайплайн зелёный, а релиза нет»](08-kvest-incident.md) | 4 ч | actionlint, права, условия | +100 XP |

```mermaid
flowchart LR
  A["CI/CD"] --> B["GitHub Actions"] --> C["образ в CI"] --> D["секреты"] --> E["GitLab CI"] --> F["свой раннер"] --> G["деплой + заголовки"] --> H((Квест))
```

!!! success "Веха портфолио-проекта"
    Пайплайн lint → тесты → образ (trivy) → публикация по тегу → деплой, тот же пайплайн в GitLab на своём раннере, заголовки безопасности на проде. Подробно — в [уроке 8](08-kvest-incident.md#-веха-проекта-m7).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m7"></div>

## Чек-лист модуля

- [ ] Сданы 8 квизов (каждый от 70 %)
- [ ] Выиграна игра «Угадай строку CI»
- [ ] CI сайта: lint, build, image зелёные, actions закреплены по SHA
- [ ] Образ `0.7.0` опубликован пайплайном по тегу
- [ ] Пайплайн в GitLab зелёный на своём раннере
- [ ] `curl -sI` показывает CSP и X-Frame-Options на проде
- [ ] Квест решён, постмортем записан
