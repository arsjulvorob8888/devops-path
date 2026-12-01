# 5. GitLab CI: stages, rules, extends, переменные

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">🎮 игра «Угадай строку CI» · +30 XP</span> <span class="dp-chip">💸 0 ₽ (свой раннер из урока 6)</span> <span class="dp-chip">🎤 вопросы: переменные и триггеры GitLab, when: always, extends, ручной запуск</span>

## Термин

- **`.gitlab-ci.yml`** в корне проекта описывает пайплайн. Верхний уровень: `stages`, `default`, `variables`, `workflow`, затем джобы — любые ключи, кроме зарезервированных.
- **`stages`** — порядок стадий. Джобы одной стадии идут параллельно. **`needs`** запускает джобу сразу после указанных, не дожидаясь конца стадии (DAG).
- **`rules`** — когда добавлять джобу в пайплайн: `if:` по переменным, `changes:` по файлам, `when:`. Заменили устаревшие `only/except`. **`workflow: rules`** решает, создавать ли пайплайн целиком.
- **`when`**: `on_success` (по умолчанию), `on_failure`, `always` (даже если предыдущие упали — уборка, отчёты), `manual` (по кнопке), `delayed`, `never`.
- **`extends`** наследует настройки из другой джобы или скрытого шаблона, имя которого начинается с точки (`.python`). Ещё есть YAML-якоря и `include:` для общих файлов.
- **Переменные**: встроенные (`CI_COMMIT_BRANCH`, `CI_DEFAULT_BRANCH`, `CI_COMMIT_SHA`, `CI_PIPELINE_SOURCE`, `CI_JOB_TOKEN`, `CI_REGISTRY_IMAGE`) и свои — в YAML или в **Settings → CI/CD → Variables**. Флаги: **Protected** (только защищённые ветки и теги), **Masked** (скрывать в логе), тип **File**.
- **Триггеры пайплайна**: push, merge request, тег, расписание (**Build → Pipeline schedules**), ручной запуск, API с trigger-токеном, а ключ `trigger:` запускает дочерний или другой проект (downstream).
- **`cache`** — ускорение между пайплайнами, **`artifacts`** — результат джобы для следующих джоб и скачивания.

!!! example "Аналогия"
    `stages` — расписание смен на заводе, `needs` — «начинай, как только тебе принесли деталь, не жди всю смену». `extends` — должностная инструкция, которую копируют для новых сотрудников. `rules` — пропускной режим: кого пускать и когда.

## Зачем

GitLab CI встречается в 65 % вакансий из нашей выборки hh.ru: в российских компаниях часто стоит свой GitLab. На собеседованиях спрашивают именно синтаксис: `when: always`, `extends`, ручной запуск, где хранятся переменные.

## Схема: пайплайн сайта в GitLab

```mermaid
flowchart LR
  subgraph lint
    Y["yamllint"]
  end
  subgraph test
    C["content"]
  end
  subgraph build
    S["site<br/>artifacts: site/"]
  end
  subgraph deploy
    P["pages<br/>только main"]
  end
  Y --> C --> S --> P
```

## Практика (5 ч)

1. Импортируйте репозиторий в GitLab: **New project → Import project → Repository by URL** (адрес GitHub-репозитория `DevOps-MyPath`) или настройте зеркало. Аккаунт GitLab создан в M0.
2. Положите в корень `.gitlab-ci.yml` (этот файл есть в репозитории курса):

```yaml
stages: [lint, test, build, deploy]

default:
  image: python:3.12-slim
  tags: [docker]               # джобы берёт только раннер с этим тегом (урок 6)
  interruptible: true

variables:
  PIP_CACHE_DIR: "$CI_PROJECT_DIR/.cache/pip"

workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
    - if: $CI_COMMIT_TAG

.python:
  cache:
    key:
      files: [requirements.txt]
    paths: [.cache/pip]
  before_script:
    - pip install -r requirements.txt

yamllint:
  stage: lint
  extends: .python
  script:
    - pip install yamllint==1.38.0
    - yamllint -c .yamllint.yml .github render.yaml .gitlab-ci.yml
    - python tools/check_headers.py

content:
  stage: test
  extends: .python
  script:
    - python tools/check_content.py
    - python tools/verify_predict.py

site:
  stage: build
  extends: .python
  script:
    - python tools/gen_stubs.py
    - mkdocs build --strict
  artifacts:
    paths: [site/]
    expire_in: 1 week

pages:
  stage: deploy
  needs: [site]
  script:
    - mv site public
  artifacts:
    paths: [public]
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

3. Проверьте синтаксис: **Build → Pipeline editor → Validate**. Локально джобы можно прогнать утилитой `gitlab-ci-local` (нужен Docker): `npx gitlab-ci-local --list`, затем `npx gitlab-ci-local site`. Мы так проверили этот файл: `yamllint`, `content` и `site` — PASS.
4. Добавьте джобу уборки с `when: always` и ручной «релиз» с `when: manual`:

```yaml
notify:
  stage: deploy
  script: echo "пайплайн $CI_PIPELINE_ID: уборка и уведомление выполняются всегда"
  when: always

release:
  stage: deploy
  script: echo "релиз $CI_COMMIT_SHORT_SHA"
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

5. Добавьте переменную `DEMO_SECRET` в **Settings → CI/CD → Variables** с флагами Masked и Protected. Убедитесь, что в джобе из незащищённой ветки она пустая.
6. Сыграйте в мини-игру ниже.

!!! warning "Частые ошибки"
    - **Джобы висят в Pending.** Нет раннера с нужным тегом. На GitLab.com общие раннеры требуют подтверждения аккаунта картой — поэтому в курсе свой раннер (урок 6).
    - **`only/except` вперемешку с `rules`.** В одной джобе нельзя. Пишите `rules`.
    - **`when: manual` без `allow_failure`.** Ручная джоба в `rules` по умолчанию блокирует пайплайн (`allow_failure: false`): статус «ожидает». Это нормально для релиза, но удивляет новичков.
    - **Секрет без Protected.** Любая ветка, в том числе из MR, его прочитает.
    - **Кэш вместо артефакта.** Следующая стадия может не получить кэш. Результат передавайте через `artifacts`.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="ci"></div>

## Квиз

<div class="dp-quiz" data-quiz="m7-05"></div>

## На собеседовании

??? question "Как и где хранятся переменные в GitLab CI/CD? Какие есть встроенные?"
    **Хороший ответ.** В `.gitlab-ci.yml` (`variables:` глобально или в джобе) — только не секретные. Секреты — в настройках проекта, группы или инстанса: **Settings → CI/CD → Variables**, с флагами Protected, Masked (и Masked and hidden), тип File для ключей и kubeconfig. Можно брать из внешнего хранилища (Vault). Встроенные: `CI_COMMIT_BRANCH`, `CI_COMMIT_SHA`, `CI_COMMIT_TAG`, `CI_DEFAULT_BRANCH`, `CI_PIPELINE_SOURCE`, `CI_PROJECT_DIR`, `CI_REGISTRY_IMAGE`, `CI_JOB_TOKEN`.

??? question "Что означает when: always и что делает extends: .plan?"
    **Хороший ответ.** `when: always` — джоба выполняется независимо от статуса предыдущих стадий, даже если они упали: уборка, уведомления, сбор логов. `extends: .plan` берёт все ключи из скрытой джобы `.plan` (имя с точкой не запускается само) и сливает их с ключами текущей джобы; свои ключи текущей джобы имеют приоритет. Так выносят общие `image`, `before_script`, `cache`.

??? question "Нужно, чтобы джоба выполнялась только при ручной активации. Как?"
    **Хороший ответ.** `when: manual`, обычно внутри `rules`: `- if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH` с `when: manual`. Появится кнопка ▶. Чтобы ручная джоба не блокировала пайплайн — `allow_failure: true`. Для прода добавляют `environment:` и защищённое окружение, чтобы нажать могли только назначенные люди.

??? question "Что такое триггеры в GitLab CI/CD?"
    **Хороший ответ.** События, которые создают пайплайн: push, merge request, тег, расписание, ручной запуск из UI и запуск через API с trigger-токеном (`POST /projects/:id/trigger/pipeline`). Ключ `trigger:` в джобе запускает downstream-пайплайн: дочерний из файла того же проекта или пайплайн другого проекта (multi-project). Источник виден в `CI_PIPELINE_SOURCE`.

<div class="dp-done" data-id="m7-05"></div>

**Источники:** [GitLab: справочник .gitlab-ci.yml](https://docs.gitlab.com/ci/yaml/), [rules](https://docs.gitlab.com/ci/jobs/job_rules/), [Предопределённые переменные](https://docs.gitlab.com/ci/variables/predefined_variables/), [Pipelines для merge request](https://docs.gitlab.com/ci/pipelines/merge_request_pipelines/), [GitLab Pages](https://docs.gitlab.com/user/project/pages/), [gitlab-ci-local](https://github.com/firecow/gitlab-ci-local).
