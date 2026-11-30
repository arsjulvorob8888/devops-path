# 3. Сборка Docker-образа в CI и публикация в GHCR

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽ (публичный пакет GHCR)</span> <span class="dp-chip">🎤 вопросы: публикация образа, тег vs digest, ускорение</span>

## Термин

- **Buildx** — сборщик Docker на BuildKit. В CI ставится `docker/setup-buildx-action`, собирает `docker/build-push-action`.
- **Кэш слоёв в CI**: `cache-from: type=gha` и `cache-to: type=gha,mode=max` хранят слои в кэше GitHub Actions. Неизменённые слои не пересобираются.
- **Smoke-тест** — быстрая проверка «образ вообще работает»: запустить контейнер, дождаться `/healthz`, проверить заголовки.
- **Сканирование** — `trivy image` ищет известные уязвимости в пакетах образа. `--exit-code 1` превращает находки в красный пайплайн.
- **`GITHUB_TOKEN`** — временный токен, который GitHub выдаёт на каждый запуск. С правом `packages: write` им можно отправить образ в `ghcr.io` без личного токена.
- **Публикация по тегу**: образ собирается и проверяется на каждом push, а в реестр уходит только при теге `v*`. Тег Git = версия образа.

!!! example "Аналогия"
    Сборка в CI — заводская партия. Smoke-тест — включить готовый прибор в розетку. trivy — проверка по списку отозванных деталей. Публикация по тегу — на склад отправляют только партии с номером версии, а не каждую пробную.

## Зачем

Образ, собранный на ноутбуке, нельзя проверить и повторить. Образ из CI собран из конкретного коммита, проверен и подписан версией. Этот джоб есть в CI курса: образ около 24 МБ, trivy без HIGH и CRITICAL, smoke-тест проверяет `/healthz` и заголовок `Content-Security-Policy`.

## Схема

```mermaid
sequenceDiagram
  participant G as GitHub Actions
  participant B as buildx + кэш gha
  participant C as контейнер
  participant T as trivy
  participant R as ghcr.io
  G->>B: build (load)
  B-->>G: devops-path:ci
  G->>C: docker run, curl /healthz
  C-->>G: 200 ok + заголовки
  G->>T: trivy image --exit-code 1
  T-->>G: 0 HIGH/CRITICAL
  G->>R: push только для тега v*
```

## Практика (4 ч)

1. Убедитесь, что в репозитории есть `Dockerfile`, `.dockerignore` и `nginx/site.conf` из [урока M6.6](../m6/06-multi-stage-i-bezopasnost.md).
2. Добавьте в `.github/workflows/ci.yml` триггер тегов и джоб `image`:

```yaml
on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:

jobs:
  # ... lint и build из урока 2
  image:
    needs: [lint, build]
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write          # только этому джобу
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/build-push-action@v7
        with:
          context: .
          load: true
          tags: devops-path:ci
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - name: Smoke-тест
        run: |
          docker run -d --name site -p 127.0.0.1:8080:8080 devops-path:ci
          for _ in $(seq 1 20); do curl -fsS http://127.0.0.1:8080/healthz && break; sleep 1; done
          curl -fsSI http://127.0.0.1:8080/ | grep -i '^content-security-policy:'
      - name: trivy
        run: >
          docker run --rm -v /var/run/docker.sock:/var/run/docker.sock
          aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 devops-path:ci
      - name: Публикация (только тег v*)
        if: startsWith(github.ref, 'refs/tags/v')
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          ACTOR: ${{ github.actor }}
          VERSION: ${{ github.ref_name }}
        run: |
          echo "$GH_TOKEN" | docker login ghcr.io -u "$ACTOR" --password-stdin
          IMAGE="ghcr.io/${GITHUB_REPOSITORY,,}"
          for t in "${VERSION#v}" "sha-${GITHUB_SHA::7}"; do
            docker tag devops-path:ci "$IMAGE:$t" && docker push "$IMAGE:$t"
          done
```

3. Push в ветку, PR: джоб собирает и проверяет, но не публикует. Второй запуск быстрее — слои из кэша.
4. Выпуск: `git tag v0.7.0 && git push origin v0.7.0`. В **Packages** появятся теги `0.7.0` и `sha-…`. Проверьте с чистого листа: `docker run --rm -p 127.0.0.1:8099:8080 ghcr.io/<логин>/devops-path:0.7.0`.
5. Проверьте, что trivy умеет валить сборку: временно поменяйте базу на `python:3.12` (полный образ) в отдельной ветке и посмотрите на красный джоб. Верните обратно.

!!! warning "Частые ошибки"
    - **`packages: write` на весь workflow.** Право нужно одному джобу публикации. Остальным хватает `contents: read`.
    - **Публикация из pull request.** Код из чужого форка не должен попадать в реестр. Условие `startsWith(github.ref, 'refs/tags/v')` или `github.event_name == 'push'`.
    - **Заглавные буквы в имени.** Имя образа в реестре — только строчные: `${GITHUB_REPOSITORY,,}`.
    - **trivy только «для отчёта».** Без `--exit-code 1` сканер ничего не блокирует.
    - **Доверять тегам.** 19 марта 2026 года атакующий с украденными ключами переписал 76 из 77 тегов `aquasecurity/trivy-action` на код, крадущий секреты раннера, и выпустил вредоносный trivy 0.69.4, а 22 марта — образы 0.69.5 и 0.69.6 на Docker Hub. Поэтому в CI курса образ trivy закреплён по digest `@sha256:…`, а actions — по SHA коммита (урок 4).

## Квиз

<div class="dp-quiz" data-quiz="m7-03"></div>

## На собеседовании

??? question "Как в CI собрать и опубликовать образ, чтобы его можно было найти по коду?"
    **Хороший ответ.** Сборка buildx с кэшем слоёв, smoke-тест и сканирование уязвимостей, затем push в реестр. Теги — версия из Git-тега (SemVer) и короткий SHA коммита, плюс метка `org.opencontainers.image.source`. Вход в реестр — временным токеном CI (`GITHUB_TOKEN` с `packages: write`, в GitLab — `CI_JOB_TOKEN`), а не личным паролем. В деплой передаю digest, чтобы запускалось ровно проверенное.

??? question "Как ускорить сборку Docker-образа в CI?"
    **Хороший ответ.** Порядок слоёв: сначала файл зависимостей и их установка, потом код. `.dockerignore`. Multi-stage, чтобы финальный образ был маленьким. Кэш BuildKit между запусками: `type=gha`, `type=registry` или локальный кэш своего раннера. Не тянуть `latest` базового образа в каждом запуске без нужды.

<div class="dp-done" data-id="m7-03"></div>

**Источники:** [Docker: GitHub Actions](https://docs.docker.com/build/ci/github-actions/), [Кэш BuildKit type=gha](https://docs.docker.com/build/cache/backends/gha/), [GHCR: публикация из Actions](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry), [Trivy: сканирование образов](https://trivy.dev/docs/latest/guide/target/container_image/), [Advisory: компрометация trivy-action, март 2026](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23).
