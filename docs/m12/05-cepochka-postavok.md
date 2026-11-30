# 5. Зависимости и цепочка поставок

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: supply chain атаки, зачем закреплять версии, Dependabot и Renovate</span>

## Термин

- **Цепочка поставок (supply chain)** — всё чужое, что попадает в ваш продукт: пакеты pip и npm, базовые образы, actions в CI, Helm-чарты, провайдеры Terraform. Атака на цепочку — когда заражают не вас, а вашу зависимость.
- **Закрепление версии (pinning)** — указывать точную версию, а не диапазон: `mkdocs-material==9.8.2`, а не `>=9`. Для образов и actions надёжнее **digest или SHA коммита**: тег можно перевесить на другой код, хеш — нельзя.
- **Lock-файл** — точные версии всех зависимостей, включая транзитивные (`poetry.lock`, `package-lock.json`, `requirements.txt` из `pip-compile --generate-hashes`, `.terraform.lock.hcl`).
- **Dependabot** — бот GitHub: следит за новыми версиями и уязвимостями зависимостей и открывает PR с обновлением. **Renovate** — то же, но гибче и работает также в GitLab, Gitea и Bitbucket.
- **SECURITY.md** — политика безопасности репозитория: как сообщить об уязвимости и чего ждать в ответ.
- **SLSA** — уровни зрелости защиты сборки: воспроизводимая сборка, подпись артефакта, происхождение (provenance).

!!! example "Аналогия"
    Ресторан отвечает за блюдо, даже если испорченные продукты привёз поставщик. Закреплённые версии — «берём только у этого поставщика, эту партию»; Dependabot — менеджер, который каждую неделю приносит новые накладные на подпись; SBOM — журнал, откуда какой продукт.

## Зачем

Громкие инциденты последних лет — именно цепочка поставок: бэкдор в xz-utils (2024), подменённый action `tj-actions/changed-files`, который печатал секреты CI в логи тысяч репозиториев (март 2025), вредоносные пакеты в PyPI и npm под похожими именами. В России к этому добавляются ограничения доступа к зарубежным реестрам: компании держат собственные зеркала (Nexus, Harbor, облачные реестры вроде [Cloud.ru Artifact Registry](https://cloud.ru/docs/artifact-registry-evolution/ug/index)) и проверяют всё, что туда попадает.

## Схема

```mermaid
flowchart LR
  subgraph ext ["чужое"]
    PyPI["PyPI: mkdocs-material"]
    Hub["Docker Hub: python, alpine"]
    Act["actions: checkout, setup-python"]
  end
  PyPI -->|"== версия"| B["сборка в CI"]
  Hub -->|"тег, лучше digest"| B
  Act -->|"SHA коммита"| B
  DB["Dependabot"] -.->|"PR с обновлением"| Repo["репозиторий"]
  Repo --> B
  B -->|"trivy, SBOM"| Img["образ в GHCR"]
```

## Практика (2,5 ч)

### 1. Actions по SHA

В CI курса все actions закреплены по SHA с комментарием версии — так рекомендует GitHub:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

Найдите незакреплённые:

```bash
grep -rn "uses:" .github/workflows/ | grep -v "@[0-9a-f]\{40\}"
```

В репозитории курса на 01.12.2026 нашлась одна строка — `actions/checkout@v4` в служебном `materialize-fonts.yml`. Исправлено в вехе модуля. SHA для тега берите со страницы релиза или `git ls-remote https://github.com/actions/checkout refs/tags/v7.0.1`.

### 2. Dependabot

`.github/dependabot.yml`:

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule: {interval: monthly}
    open-pull-requests-limit: 3
    groups:
      actions: {patterns: ["*"]}     # одно PR на все actions
  - package-ecosystem: pip
    directory: /
    schedule: {interval: monthly}
    open-pull-requests-limit: 3
  - package-ecosystem: docker
    directory: /
    schedule: {interval: monthly}
    open-pull-requests-limit: 3
```

Dependabot понимает SHA с комментарием: обновит и хеш, и `# v7.0.1`. Каждое его PR проходит тот же CI — поэтому так важны тесты: зелёный CI = обновление можно вливать. Включите также **Dependabot alerts** и **security updates** (Settings → Code security): они открывают PR сразу, когда у зависимости появляется CVE.

Renovate — альтернатива, если репозиторий в GitLab: тот же смысл, конфиг `renovate.json`, умеет автослияние патчей при зелёном CI.

### 3. Транзитивные зависимости

`requirements.txt` курса закрепляет только `mkdocs-material==9.8.2`, а он тянет ещё два десятка пакетов без версий. Полный lock-файл с хешами:

```bash
pipx run --spec pip-tools pip-compile --generate-hashes -o requirements.lock requirements.txt
pip install --require-hashes -r requirements.lock
```

Пакет, подменённый на PyPI под той же версией, не пройдёт проверку хеша.

### 4. Образы по digest

```bash
docker buildx imagetools inspect alpine:3.24 --format '{{json .Manifest.Digest}}'
# "sha256:…"
```

`FROM alpine:3.24@sha256:…` — тег для человека, digest для машины. Dependabot с `package-ecosystem: docker` будет обновлять и его.

### 5. SECURITY.md

```markdown
# Политика безопасности
Нашли уязвимость — не открывайте публичный issue.
Напишите через GitHub: Security → Report a vulnerability (приватное сообщение).
Отвечу в течение 7 дней. Поддерживается только последняя версия в ветке main.
```

GitHub показывает файл во вкладке Security, а кнопка приватного сообщения включается в Settings → Code security → Private vulnerability reporting.

!!! warning "Частые ошибки"
    - **Тег вместо SHA у сторонних actions.** Владелец (или взломщик) перевешивает тег — и ваш CI запускает чужой код с вашими секретами.
    - **Dependabot без тестов.** PR вливают не глядя — или наоборот копят по сотне. Группируйте, ограничивайте число, вливайте при зелёном CI.
    - **`pull_request_target` с checkout кода из PR.** Код из форка получает секреты репозитория — классическая дыра в GitHub Actions.
    - **`curl … | bash` в Dockerfile и CI.** Скрипт может поменяться завтра. Скачать, сверить sha256, запустить — как сделано с провайдером Terraform в CI курса.

## Квиз

<div class="dp-quiz" data-quiz="m12-05"></div>

## На собеседовании

??? question "Что такое атака на цепочку поставок? Как защищаться?"
    **Хороший ответ.** Злоумышленник заражает не ваш код, а то, что вы используете: библиотеку, базовый образ, action, инструмент сборки (xz-utils, tj-actions, SolarWinds). Защита: закреплённые версии и lock-файлы с хешами, actions и образы по SHA/digest, внутренние зеркала и проверка того, что туда попадает, сканирование (trivy, Dependabot alerts), минимальные права у CI, SBOM, подпись артефактов (cosign) и проверка подписи при деплое.

??? question "Зачем закреплять GitHub Action по SHA, если есть тег версии?"
    **Хороший ответ.** Тег в Git изменяемый: его можно перевесить на другой коммит, и при следующем запуске CI выполнит другой код с доступом к секретам — так и случилось с tj-actions/changed-files. SHA коммита неизменяем. Чтобы не терять читаемость, рядом пишут комментарий с версией, а обновления приносит Dependabot или Renovate.

??? question "Как организовать обновление зависимостей в команде?"
    **Хороший ответ.** Бот (Dependabot или Renovate) по расписанию открывает PR, обновления сгруппированы (все patch-версии одним PR), число открытых PR ограничено. Каждое PR проходит CI с тестами и сканерами; патчи при зелёном CI можно вливать автоматически, мажорные версии — с ревью и чтением changelog. Уязвимые версии обновляются вне расписания по security alert.

<div class="dp-done" data-id="m12-05"></div>

**Источники:** [GitHub: hardening Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions), [dependabot.yml](https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuration-options-for-the-dependabot.yml-file), [Renovate](https://docs.renovatebot.com/), [SECURITY.md](https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository), [SLSA](https://slsa.dev/), [OpenSSF Scorecard](https://securityscorecards.dev/), [Cloud.ru Artifact Registry](https://cloud.ru/docs/artifact-registry-evolution/ug/index).
