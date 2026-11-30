# 7. Реестры образов: GHCR и Cloud.ru Artifact Registry

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">💸 0 ₽ (GHCR для публичных образов)</span> <span class="dp-chip">🎤 вопросы: какой командой публикуются образы, тег vs digest</span>

## Термин

- **Реестр** (registry) хранит образы, **репозиторий** внутри реестра — все версии одного образа, **тег** — имя версии. Полное имя: `реестр/пространство/образ:тег`, например `ghcr.io/arsjulvorob8888/devops-path:0.6.0`. Без реестра в имени подразумевается Docker Hub (`docker.io/library/…`).
- **GitHub Container Registry (ghcr.io)** — реестр рядом с кодом. Публичные образы хранятся и скачиваются бесплатно. Вход — по токену с правом `write:packages`, а в GitHub Actions — встроенный `GITHUB_TOKEN` (M7).
- **Cloud.ru Artifact Registry** — российский реестр для Docker-образов, Helm-чартов и пакетов. Адрес реестра — `<имя>.cr.cloud.ru`, вход по ключу доступа (Key ID и Key Secret), есть сканирование образов на уязвимости. Пригодится в M8–M10, когда кластер и CI будут в Cloud.ru.
- **Стратегия тегов**: неизменяемая версия по SemVer (`0.6.0`, как в M4) плюс короткий хеш коммита (`sha-1a2b3c4`), чтобы по образу найти код. `latest` — только для удобства, не для деплоя. Самая надёжная ссылка — **digest** `@sha256:…`: тег можно перевесить, а digest — нет.

!!! example "Аналогия"
    Реестр — склад, репозиторий — стеллаж одного товара, тег — этикетка на коробке, digest — заводской серийный номер. Этикетку можно переклеить, серийный номер — нет.

## Схема

```mermaid
flowchart LR
  D["docker build -t devops-path:0.6.0"] --> T["docker tag → ghcr.io/…/devops-path:0.6.0"]
  T --> P["docker push"] --> G[("ghcr.io")]
  T -.-> C[("&lt;реестр&gt;.cr.cloud.ru")]
  G --> R["docker pull на сервере / в Kubernetes"]
```

## Практика (2,5 ч)

### GHCR

1. GitHub → **Settings → Developer settings → Personal access tokens → Tokens (classic)** → токен с правом `write:packages` и сроком 30 дней. Токен — секрет: не вставляйте его в чат, заметки и команды с аргументом.
2. Вход и публикация:

```bash
read -rs CR_PAT                          # вставьте токен, ввод не отображается
echo "$CR_PAT" | docker login ghcr.io -u arsjulvorob8888 --password-stdin && unset CR_PAT

VER=0.6.0; SHA=$(git rev-parse --short HEAD)
docker build -t ghcr.io/arsjulvorob8888/devops-path:$VER \
  --label org.opencontainers.image.source=https://github.com/arsjulvorob8888/devops-path .
docker tag ghcr.io/arsjulvorob8888/devops-path:$VER ghcr.io/arsjulvorob8888/devops-path:sha-$SHA
docker push ghcr.io/arsjulvorob8888/devops-path:$VER
docker push ghcr.io/arsjulvorob8888/devops-path:sha-$SHA
docker buildx imagetools inspect ghcr.io/arsjulvorob8888/devops-path:$VER | head -3   # digest
```

3. По умолчанию пакет приватный. Сделайте его публичным: страница пакета → **Package settings → Change visibility → Public**. Метка `org.opencontainers.image.source` привязывает пакет к репозиторию.
4. Проверка «с чистого листа»: `docker rmi` локальные теги, затем `docker run --rm -p 127.0.0.1:8099:8080 ghcr.io/arsjulvorob8888/devops-path:0.6.0`.

### Cloud.ru Artifact Registry (по желанию)

Порядок по документации: личный кабинет → **Artifact Registry → Создать реестр** (тип доступа «Приватный») → персональный ключ доступа → `docker login <реестр>.cr.cloud.ru` → `docker tag` → `docker push`. Перед созданием посмотрите тарифы сервиса, а после урока удалите тестовые образы.

```bash
docker login <реестр>.cr.cloud.ru -u <key_id> --password-stdin   # Key Secret вводится с клавиатуры
docker tag devops-path:dev <реестр>.cr.cloud.ru/devops-path:0.6.0
docker push <реестр>.cr.cloud.ru/devops-path:0.6.0
```

!!! warning "Частые ошибки"
    - **`docker login -p токен`.** Токен попадает в историю shell и в список процессов. Используйте `--password-stdin`.
    - **Перезаписывать тег версии** новым образом. В Cloud.ru повторный push с тем же тегом переносит тег на новый образ. Выпускайте новую версию.
    - **Деплой по `latest`.** Невозможно понять и откатить, что запущено.
    - **Бессрочный токен с правом `delete:packages`.** Давайте минимум прав и срок.

## Квиз

<div class="dp-quiz" data-quiz="m6-07"></div>

## На собеседовании

??? question "Какой командой публикуются образы в registry?"
    **Хороший ответ.** `docker login реестр` (лучше `--password-stdin` или credential helper), затем `docker tag образ реестр/проект/образ:версия` и `docker push реестр/проект/образ:версия`. Или сразу `docker build -t полное_имя --push` через buildx. В CI вход делается токеном из секретов, публикуются теги версии и коммита.

??? question "Чем ссылка на образ по тегу отличается от ссылки по digest?"
    **Хороший ответ.** Тег — изменяемый указатель: `nginx:1.30` сегодня и через месяц — разные образы. Digest `@sha256:…` — хеш манифеста, однозначно определяет содержимое. Для воспроизводимости и безопасности в продакшене фиксируют digest (или неизменяемые теги в реестре), а обновления делают осознанно — например, через Renovate или Dependabot.

<div class="dp-done" data-id="m6-07"></div>

**Источники:** [GitHub: Working with the Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry), [docker push](https://docs.docker.com/reference/cli/docker/image/push/), [docker login](https://docs.docker.com/reference/cli/docker/login/), [Cloud.ru Artifact Registry: быстрый старт](https://cloud.ru/docs/artifact-registry-evolution/ug/topics/quickstart), [Cloud.ru: загрузка образа](https://cloud.ru/docs/artifact-registry-evolution/ug/topics/guides__artifact-push), [OCI image annotations](https://github.com/opencontainers/image-spec/blob/main/annotations.md).
