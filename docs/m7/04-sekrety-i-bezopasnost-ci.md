# 4. Секреты, окружения и безопасность CI

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: как хранить секреты для CI, как защитить CI/CD</span>

## Термин

- **Секрет CI** — значение, которое хранится зашифрованным в настройках репозитория (GitHub: **Settings → Secrets and variables → Actions**) и попадает в джоб как `${{ secrets.ИМЯ }}`. В логах GitHub заменяет его на `***`, но маскировка ловит только точное значение: base64 или кусок строки уже не скроются.
- **Environment (окружение)** — именованная цель деплоя (`production`) со своими секретами и правилами: обязательные ревьюеры, ожидание, разрешённые ветки. Секрет окружения доступен только джобу с `environment: production`.
- **`permissions:`** — права `GITHUB_TOKEN`. Принцип наименьших прав: `contents: read` по умолчанию, остальное — точечно джобу.
- **OIDC** — вместо долгоживущего ключа облака джоб получает короткий подписанный токен (`permissions: id-token: write`) и меняет его у облака на временный доступ. Ключ нечего красть.
- **Закрепление по SHA** — `uses: actions/checkout@3d3c42e…  # v7.0.1`. Тег можно переписать, коммит — нет.
- **Инъекция в скрипт** — подстановка `${{ github.event.pull_request.title }}` прямо в `run:` превращает заголовок PR в код shell. Безопасно — через `env:`.
- **`pull_request_target`** — запускается с секретами в контексте базовой ветки. Если в нём сделать checkout кода из форка и запустить его — секреты утекут.

!!! example "Аналогия"
    Секрет — ключ от склада у вахтёра: выдают только нужной смене и под роспись. OIDC — разовый пропуск на один день вместо дубликата ключа. Закрепление по SHA — пломба: если её сорвали, видно сразу.

## Зачем

Пайплайн с правом деплоя — самая ценная цель для атакующего: у него есть ключи от прода. В марте 2026 года вредоносные версии trivy-action крали секреты из памяти раннеров тысяч репозиториев (урок 3). Вопрос «как защитить CI/CD» задают на каждом втором собеседовании.

## Схема: OIDC вместо ключа

```mermaid
sequenceDiagram
  participant J as джоб (environment: production)
  participant G as GitHub OIDC
  participant C as облако (IAM)
  J->>G: id-token: write → запросить JWT
  G-->>J: короткоживущий JWT: repo, ref, environment
  J->>C: обменять JWT на временный доступ
  C-->>J: доступ проверен по repo и environment
  Note over J,C: долгоживущего ключа нет — красть нечего
```

## Практика (4 ч)

1. **Секрет и окружение.** В `ci-lab` создайте environment `production` (**Settings → Environments**) с правилом **Required reviewers** (вы сами) и секретом `DEMO_TOKEN` (любая строка). Джоб:

```yaml
  deploy:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - name: Используем секрет без вывода
        env:
          TOKEN: ${{ secrets.DEMO_TOKEN }}
        run: test -n "$TOKEN" && echo "секрет получен, длина ${#TOKEN}"
```

Запуск остановится и будет ждать вашего одобрения. Посмотрите, что значение секрета в логе не видно.

2. **Инъекция.** Добавьте шаг `run: echo "${{ github.event.pull_request.title }}"` и проверьте actionlint: он предупредит `potentially untrusted`. Перепишите через `env: TITLE: ...` и `echo "$TITLE"`.
3. **Закрепите actions по SHA.** Узнать коммит тега: `git ls-remote https://github.com/actions/checkout 'refs/tags/v7.0.1^{}'`. Запишите `uses: actions/checkout@<sha> # v7.0.1`. Обновлять такие ссылки помогает Dependabot: файл `.github/dependabot.yml` с `package-ecosystem: github-actions`.
4. **Ревизия прав.** Пройдите по своим workflow: у всех есть верхнеуровневый `permissions: contents: read`? Кому реально нужен `write`?
5. **Поиск утечек.** Запустите `gitleaks` по истории репозитория: `docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:latest git /repo`. Найденный секрет нужно **отозвать**, а не только удалить из файла: история Git и форки его помнят.

!!! warning "Частые ошибки"
    - **`echo $SECRET` «для отладки».** Маскировка не спасает от преобразований. Проверяйте наличие: `test -n`, длину, хеш.
    - **Секреты в переменных уровня workflow.** Отдавайте секрет только шагу, которому он нужен.
    - **Self-hosted раннер для публичного репозитория.** Любой PR из форка выполнит код на вашей машине. Свой раннер — только для приватных проектов или с ручным одобрением запусков из форков.
    - **Бессрочные ключи облака в секретах.** Где можно — OIDC. Где нельзя — короткий срок и ротация.

## Квиз

<div class="dp-quiz" data-quiz="m7-04"></div>

## На собеседовании

??? question "Как хранить секреты для CI?"
    **Хороший ответ.** Не в репозитории и не в YAML. В секретах CI-системы (GitHub Secrets, GitLab CI/CD variables с флагами Masked и Protected), лучше на уровне окружения, чтобы прод-секреты получал только деплой из защищённой ветки. Ещё лучше — внешний менеджер секретов (Vault, Lockbox у облака) или OIDC без долгоживущих ключей. В джоб — через переменные окружения конкретного шага, без вывода в лог. Плюс ротация и сканер утечек (gitleaks) в пайплайне.

??? question "Как защитить CI/CD от компрометации?"
    **Хороший ответ.** Минимальные права токена (`permissions`), закрепление сторонних actions и образов по SHA или digest, Dependabot для обновлений. Секреты — только защищённым веткам и окружениям с ревью. Никаких `${{ }}` от пользователя прямо в `run:`. Осторожно с `pull_request_target` и self-hosted раннерами в публичных репозиториях. Защита ветки `main`: обязательный ревью и зелёный CI. Изолированные эфемерные раннеры. Аудит логов и быстрая ротация ключей, если зависимость скомпрометирована, как trivy-action в 2026 году.

<div class="dp-done" data-id="m7-04"></div>

**Источники:** [GitHub: Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use), [GitHub: OpenID Connect](https://docs.github.com/en/actions/concepts/security/openid-connect), [GitHub: Environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments), [GitLab: секреты в CI/CD](https://docs.gitlab.com/ci/secrets/), [gitleaks](https://github.com/gitleaks/gitleaks).
