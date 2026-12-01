# 3. Pull/Merge Request, ревью и стратегии ветвления

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">🏁 часть вехи: защита main</span> <span class="dp-chip">🎤 вопросы: GitFlow, trunk-based, как часто деплоите, ревью</span>

## Термин

- **Pull Request** (GitHub) или **Merge Request** (GitLab) — запрос влить ветку в `main` с обсуждением, ревью и автоматическими проверками CI.
- **Code review** — коллега читает изменения до мержа. Цель — найти ошибки и поделиться знаниями, а не «поставить галочку».
- **Защита ветки**: в `main` нельзя пушить напрямую, мерж только через PR, обязательны зелёный CI и одобрение. На GitHub это **Rulesets** или Branch protection rules, на GitLab — Protected branches и настройки Merge request approvals.
- **CODEOWNERS** — файл, который назначает обязательных ревьюеров для путей (`/infra/ @devops-team`).
- **Стратегии ветвления**:
    - **GitHub flow** — `main` всегда готов к выкатке, короткие feature-ветки, PR, мерж, деплой.
    - **GitFlow** — ветки `develop`, `release/*`, `hotfix/*`, `main`. Подходит для редких версионных релизов и тяжеловесен для непрерывной поставки.
    - **Trunk-based development** — все часто (не реже раза в день) вливают маленькие изменения в trunk. Незаконченное прячут за feature flags. Это основа CI/CD.
- **Conventional Commits** — формат сообщений `тип(область): описание`: `feat`, `fix`, `docs`, `ci`, `refactor`, `test`, `chore`. `feat!` или `BREAKING CHANGE:` означает несовместимое изменение. Из таких сообщений генерируют CHANGELOG и версию.

!!! example "Аналогия"
    PR — заявка на изменение проекта дома. Её смотрит инженер-проверяющий (ревьюер), автоматическая экспертиза (CI) проверяет нормы, и только после двух «ок» изменение вносят в утверждённый чертёж (`main`). Защита ветки — правило, что в утверждённый чертёж нельзя дорисовать что-то карандашом в обход экспертизы.

## Зачем

На работе вы не пушите в `main`. Ваш день — это ветка, PR, ревью, CI, мерж. Работодатель увидит в вашем репозитории PR с осмысленными описаниями и зелёными проверками — это доказательство командного навыка без коммерческого опыта.

## Схема: жизненный цикл PR

```mermaid
flowchart LR
  B["git switch -c feat/x"] --> C["коммиты"] --> P["git push -u origin feat/x"] --> PR["Pull Request"]
  PR --> CI{"CI зелёный?"}
  CI -- нет --> C
  CI -- да --> R{"ревью: approve?"}
  R -- "изменения" --> C
  R -- да --> M["Squash & merge в main"] --> D["автодеплой на Render"]
```

## Практика (2 ч) — свой репозиторий DevOps-MyPath

1. **Шаблон PR.** Создайте `.github/pull_request_template.md`:

    ```markdown
    ## Что и зачем
    <!-- Одной-двумя фразами -->
    ## Как проверить
    - [ ] `make test` зелёный
    - [ ] страница открывается локально (`mkdocs serve`)
    ## Связано с
    <!-- задача, модуль курса -->
    ```

2. **Защита `main`.** GitHub → репозиторий → **Settings → Rules → Rulesets → New branch ruleset**: цель `main`, включите *Restrict deletions*, *Block force pushes*, *Require a pull request before merging* и *Require status checks to pass* с проверкой из CI (джоба «Проверка контента и сборка сайта»). Для публичных репозиториев это бесплатно.

    !!! warning "Важно для этого курса"
        После включения правила прямые пуши в `main` перестанут работать у всех, включая помощников, которые публикуют уроки. Включайте защиту, когда будете готовы вести изменения только через PR.

3. **Первый PR.** Ветка `docs/readme-badges` → добавьте в README бейдж CI → `git push -u origin docs/readme-badges` → откройте PR по шаблону → дождитесь зелёного CI → **Squash and merge**.

4. **Ревью себя.** Во вкладке *Files changed* оставьте один комментарий к строке: так выглядит ревью.

!!! warning "Частые ошибки"
    - **PR на 2000 строк.** Его не отревьюят, а пролистают. Держите PR маленькими: одна цель — один PR.
    - **«LGTM» без чтения.** Ревьюер отвечает за код наравне с автором.
    - **Долгоживущие ветки.** Через две недели конфликты гарантированы. Вливайте часто.

## Квиз

<div class="dp-quiz" data-quiz="m4-03"></div>

## На собеседовании

??? question "Что такое GitFlow? Чем от него отличается trunk-based development?"
    **Хороший ответ.** GitFlow — модель с долгоживущими `main` и `develop` и временными `feature/*`, `release/*`, `hotfix/*`. Подходит для продуктов с версиями и редкими релизами. Trunk-based — короткие ветки (часы или дни) или коммиты прямо в trunk, частая интеграция, feature flags вместо долгих веток, `main` всегда деплоебелен. Это требование для настоящего CI/CD и высоких метрик DORA.

??? question "Как часто вы деплоите и сколько занимает путь от коммита до прода?"
    **Хороший ответ.** Честно про свой проект: «в учебном проекте каждый мерж в main автоматически деплоится на Render. От пуша до живого сайта — несколько минут, это видно в истории деплоев». Добавьте, что это метрики DORA: deployment frequency и lead time for changes. Цифры не выдумывайте, называйте только измеренные.

??? question "Что вы смотрите на код-ревью инфраструктурного кода?"
    **Хороший ответ.** Безопасность (секреты, открытые порты, права), идемпотентность, читаемость и имена, вывод `terraform plan` или dry-run (что реально изменится и не будет ли пересоздания), обратная совместимость, наличие тестов и документации, размер изменения.

??? question "Как в GitLab CI/CD или на GitHub запретить мерж без зелёного пайплайна?"
    **Хороший ответ.** GitHub: ruleset или branch protection с *Require status checks to pass*. GitLab: Settings → Merge requests → *Pipelines must succeed* и защищённая ветка без права push для разработчиков.

<div class="dp-done" data-id="m4-03"></div>

**Источники:** [GitHub Docs: About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [GitHub: pull request templates](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository), [GitLab: protected branches](https://docs.gitlab.com/user/project/repository/branches/protected/), [Conventional Commits 1.0.0](https://www.conventionalcommits.org/ru/v1.0.0/), [trunkbaseddevelopment.com](https://trunkbaseddevelopment.com/).
