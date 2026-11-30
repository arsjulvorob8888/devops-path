# 6. Свой GitLab Runner в Docker

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">💸 0 ₽ (WSL2 и Docker из M6)</span> <span class="dp-chip">🎤 вопрос: как выполнять сборку и деплой на разных машинах</span>

## Термин

- **GitLab Runner** — агент, который забирает джобы у GitLab и выполняет их. Сам ходит к GitLab по HTTPS, поэтому входящие порты на вашей машине не нужны.
- **Executor** — как раннер выполняет джобу: `shell` (прямо в системе), `docker` (каждая джоба в свежем контейнере из `image:`), `kubernetes` (в поде, M10) и другие.
- **Runner authentication token** (`glrt-…`) — токен, который выдаёт GitLab при создании раннера в UI. Старые registration tokens устарели, их удаление запланировано в GitLab 20.0.
- **Теги раннера** — метки (`docker`, `wsl`). Джоба с `tags: [docker]` уйдёт только раннеру с этим тегом. Так сборку отправляют на один хост, а деплой — на другой.
- **`config.toml`** — настройки раннера: адрес GitLab, токен, executor, лимит параллельных джоб `concurrent`, образ по умолчанию.

!!! example "Аналогия"
    GitLab — диспетчер такси, раннер — водитель с приложением. Водитель сам спрашивает «есть заказы?», диспетчеру не нужно знать его адрес. Теги — класс машины: грузовой заказ уйдёт только грузовику.

## Зачем

На GitLab.com общие раннеры работают только после подтверждения аккаунта картой. Свой раннер в WSL2 бесплатный, быстрый и тёплый: кэш Docker-образов остаётся между запусками. В компаниях со своим GitLab раннеры почти всегда свои — их настройку спрашивают на собеседованиях.

## Схема

```mermaid
sequenceDiagram
  participant R as gitlab-runner (Docker в WSL2)
  participant G as gitlab.com
  participant J as контейнер джобы
  R->>G: HTTPS: есть джобы с тегом docker?
  G-->>R: джоба site + CI_JOB_TOKEN
  R->>J: docker run python:3.12-slim
  J-->>R: лог и artifacts
  R->>G: статус, лог, артефакты
```

## Практика (3 ч)

1. **Создайте раннер в GitLab.** Проект → **Settings → CI/CD → Runners → New project runner**. Теги: `docker`. Платформа — Linux. GitLab покажет токен `glrt-…`. Это секрет: не сохраняйте его в заметки и не вставляйте в чат.
2. **Запустите раннер в Docker (WSL2):**

```bash
mkdir -p ~/gitlab-runner/config
docker run -d --name gitlab-runner --restart always \
  -v ~/gitlab-runner/config:/etc/gitlab-runner \
  -v /var/run/docker.sock:/var/run/docker.sock \
  gitlab/gitlab-runner:alpine
```

3. **Зарегистрируйте.** Токен читаем с клавиатуры, чтобы он не попал в историю shell:

```bash
read -rs RUNNER_TOKEN                       # вставьте glrt-… и нажмите Enter
docker run --rm -v ~/gitlab-runner/config:/etc/gitlab-runner gitlab/gitlab-runner:alpine \
  register --non-interactive --url https://gitlab.com --token "$RUNNER_TOKEN" \
  --executor docker --docker-image alpine:3.24 --description wsl-runner
unset RUNNER_TOKEN
docker logs --tail 5 gitlab-runner          # Checking for jobs... received
```

С неверным токеном регистрация падает с `Verifying runner... is not valid` и `PANIC: Failed to verify the runner` — мы проверили это поведение на версии 19.6.1.

4. **Проверьте.** В **Settings → CI/CD → Runners** раннер зелёный. Запустите пайплайн из урока 5: джобы уходят к вашему раннеру, второй запуск быстрее — образ `python:3.12-slim` уже скачан.
5. **Ограничьте.** В `~/gitlab-runner/config/config.toml` поставьте `concurrent = 2`, перезапустите: `docker restart gitlab-runner`. В настройках раннера в GitLab включите **Lock to current projects**.
6. **Сборка образов.** Для `docker build` внутри джобы есть два пути: смонтировать сокет (`volumes = ["/var/run/docker.sock:/var/run/docker.sock"]` в секции `[runners.docker]`) или сервис `docker:dind` с `privileged = true`. Оба дают джобе права root на хосте. Безопаснее собирать без демона: BuildKit rootless или kaniko-подобные сборщики.
7. **Уборка после курса:** удалите раннер в UI, затем `docker rm -f gitlab-runner && rm -rf ~/gitlab-runner`.

!!! warning "Частые ошибки"
    - **Раннер для публичного проекта без ограничений.** Любой MR выполнит произвольный код на вашей машине. Только свои проекты, защищённые ветки, Lock to current projects.
    - **Токен в аргументе команды из истории.** `read -rs` и `unset`, а утёкший токен — сразу удалить раннер в UI.
    - **Джоба Pending «stuck».** Тег в `.gitlab-ci.yml` не совпадает с тегами раннера, либо раннер не берёт джобы без тегов (**Run untagged jobs** выключено).
    - **`privileged = true` «чтобы заработало».** Это root на хосте для каждой джобы. Включайте осознанно и только на изолированной машине.

## Квиз

<div class="dp-quiz" data-quiz="m7-06"></div>

## На собеседовании

??? question "Как в GitLab настроить выполнение сборки и деплоя на разных машинах?"
    **Хороший ответ.** Зарегистрировать два раннера с разными тегами, например `build` на сборочном сервере с Docker и `deploy` на машине в контуре прода, и указать в джобах `tags: [build]` и `tags: [deploy]`. Деплойный раннер — protected (берёт только защищённые ветки) и привязан к проекту. Артефакты сборки передаются через `artifacts` или реестр образов. Альтернатива — один раннер и деплой по SSH с ключом из защищённой File-переменной, но разделение по тегам надёжнее.

??? question "Чем отличаются executor shell и docker?"
    **Хороший ответ.** `shell` выполняет джобу прямо в системе под пользователем `gitlab-runner`: быстро, но джобы видят друг друга, а окружение копит мусор. `docker` запускает каждую джобу в свежем контейнере из `image:`: воспроизводимо и изолированно, версии инструментов задаются образом. Для Kubernetes есть executor `kubernetes`: каждая джоба — отдельный под.

<div class="dp-done" data-id="m7-06"></div>

**Источники:** [GitLab Runner: регистрация](https://docs.gitlab.com/runner/register/), [Установка в Docker](https://docs.gitlab.com/runner/install/docker/), [Раннеры GitLab](https://docs.gitlab.com/ci/runners/), [Executors](https://docs.gitlab.com/runner/executors/), [Docker-in-Docker в GitLab CI](https://docs.gitlab.com/ci/docker/using_docker_build/).
