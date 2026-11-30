# 6. Квест «Токен в истории» и веха: security-джоба в CI

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, нужен только Docker</span>

!!! danger "Пятница, 18:40. Сообщение в рабочем чате"
    «Нам написал незнакомец: в нашем публичном репозитории магазина лежит токен деплоя. Стажёр говорит, что удалил файл ещё во вторник. Заодно безопасник просил посмотреть Dockerfile и CI — "там всё нараспашку". Разберитесь до понедельника.» Задачи: в истории нет секрета, контейнер не работает от root, у CI минимальные права и actions закреплены по SHA.

## Подготовка (5 мин)

Нужен Docker и [git filter-repo](https://github.com/newren/git-filter-repo) (`pipx install git-filter-repo`). Токен генерируется случайно — настоящего секрета в квесте нет.

```bash
# Квест M12: создаёт ~/quest-m12 — репозиторий «после утечки»
set -e
Q=~/quest-m12; rm -rf "$Q"; mkdir -p "$Q/.github/workflows"; cd "$Q"
git init -q -b main && git config user.name "Стажёр" && git config user.email intern@example.com
echo 'print("Магазин работает")' > app.py
cat > Dockerfile <<'EOF'
FROM python:3.12-slim
WORKDIR /app
COPY . .
CMD ["python", "app.py"]
EOF
cat > .github/workflows/ci.yml <<'EOF'
name: CI
on: [push]
permissions: write-all
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: python app.py
EOF
git add . && git commit -qm "init: магазин"
printf 'DEPLOY_TOKEN=ghp_%s\n' "$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36)" > config.env
git add config.env && git commit -qm "конфиг для деплоя"
echo 'print("Магазин работает, версия 2")' > app.py
git rm -q config.env && git add app.py && git commit -qm "убрал конфиг, обновил app"
cat > .quest-check <<'EOF'
#!/usr/bin/env bash
# Проверка квеста M12: история, Dockerfile, права CI
cd "$(dirname "$0")"; ok=0
GL=zricethezav/gitleaks:v8.28.0; TV=aquasec/trivy:0.76.2
if docker run --rm -v "$PWD:/repo" $GL git /repo --redact --no-banner >/dev/null 2>&1; then
  echo "✅ 1. В истории Git секретов нет"; else echo "❌ 1. gitleaks находит секрет в истории (подсказка: git log --all -p)"; ok=1; fi
if docker run --rm -v "$PWD:/repo" -w /repo -v "$HOME/.cache/trivy:/root/.cache/trivy" $TV config --severity HIGH,CRITICAL --exit-code 1 --quiet . >/dev/null 2>&1; then
  echo "✅ 2. Dockerfile проходит trivy config"; else echo "❌ 2. trivy config: есть HIGH/CRITICAL (подсказка: от чьего имени работает контейнер?)"; ok=1; fi
wf=.github/workflows/ci.yml
if grep -q "write-all" $wf || ! grep -Eq "^\s*contents:\s*read" $wf; then
  echo "❌ 3. У GITHUB_TOKEN лишние права"; ok=1; else echo "✅ 3. Права GITHUB_TOKEN минимальные"; fi
if grep -E "uses:" $wf | grep -vqE "@[0-9a-f]{40}"; then
  echo "❌ 4. Есть action, закреплённый не по SHA"; ok=1; else echo "✅ 4. Actions закреплены по SHA"; fi
[ $ok = 0 ] && echo "🎉 Утечка закрыта. Квест пройден!"; exit $ok
EOF
chmod +x .quest-check
echo "Готово: cd ~/quest-m12 && ./.quest-check"
```

```bash
cd ~/quest-m12 && ./.quest-check
# ❌ 1. gitleaks находит секрет в истории (подсказка: git log --all -p)
# ❌ 2. trivy config: есть HIGH/CRITICAL (подсказка: от чьего имени работает контейнер?)
# ❌ 3. У GITHUB_TOKEN лишние права
# ❌ 4. Есть action, закреплённый не по SHA
```

## Расследование

1. Найдите, в каком коммите и файле был секрет: `git log --all --oneline -- '*.env'`, `git show <коммит>`, или сразу `gitleaks git` с `-v`.
2. Решите, что делать **в первую очередь** в реальной жизни. (Ответ — в разборе.)
3. Уберите файл из всей истории.
4. Прогоните `trivy config .` и прочитайте находку про Dockerfile.
5. Посмотрите на `permissions` и `uses:` в `.github/workflows/ci.yml`.

??? tip "Подсказка 1: история"
    `git filter-repo --invert-paths --path config.env --force`. После этого `git log --all -p | grep -c ghp_` должен дать 0.

??? tip "Подсказка 2: Dockerfile"
    Нужна инструкция `USER` с непривилегированным пользователем, например `USER 10001`. И заодно `COPY . .` копирует в образ всё подряд — лучше копировать только нужное.

??? tip "Подсказка 3: CI"
    `permissions: write-all` заменить на `contents: read`. SHA для `actions/checkout` v7.0.1: `git ls-remote https://github.com/actions/checkout refs/tags/v7.0.1`.

??? success "Разбор и решение"
    **Первым делом в реальности — отозвать токен** в GitHub и выпустить новый, затем проверить журнал: пользовались ли им. Всё остальное — потом.

    ```bash
    cd ~/quest-m12
    git filter-repo --invert-paths --path config.env --force

    cat > Dockerfile <<'DOCKER'
    FROM python:3.12-slim
    WORKDIR /app
    COPY app.py .
    USER 10001
    CMD ["python", "app.py"]
    DOCKER

    cat > .github/workflows/ci.yml <<'YML'
    name: CI
    on: [push]
    permissions:
      contents: read
    jobs:
      build:
        runs-on: ubuntu-latest
        steps:
          - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          - run: python app.py
    YML

    git add Dockerfile .github && git commit -qm "fix: non-root, минимальные права, actions по SHA"
    ./.quest-check     # 🎉 Утечка закрыта. Квест пройден!
    ```

    Почему так. Коммит «убрал конфиг» удалил файл только из последней версии, а `git log -p` и любой клон по-прежнему отдавали токен. `filter-repo` переписал историю — коммит «конфиг для деплоя» опустел и исчез. В общем репозитории дальше `git push --force`, просьба всем переклонировать и проверка форков. Контейнер от root при уязвимости в приложении даёт атакующему root внутри контейнера и шаг к хосту. `write-all` давал любому шагу CI, в том числе стороннему action, право пушить в репозиторий и менять релизы; а `@v4` — тег, который можно перевесить на чужой код. Профилактика: pre-commit с gitleaks, джоба `security` в CI, push protection GitHub.

<div class="dp-done" data-id="m12-quest" data-xp="100" data-label="Квест «Токен в истории» пройден"></div>

## 🏁 Веха проекта M12

!!! success "Security-джоба в CI"
    1. Джоба `security` в `.github/workflows/ci.yml` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/blob/main/.github/workflows/ci.yml): checkout с `fetch-depth: 0`, gitleaks по всей истории с `--redact`, `trivy fs` по зависимостям, секретам и IaC — HIGH и CRITICAL валят сборку. Джоба `image` ждёт `security`.
    2. `.trivyignore.yaml` — только осознанные исключения, с путём, причиной и `expired_at`.
    3. `.pre-commit-config.yaml` с gitleaks, хук установлен у вас локально.
    4. `.github/dependabot.yml` для actions, pip и docker; все actions — по SHA.
    5. `SECURITY.md` и включённый Private vulnerability reporting; `notes/threat-model.md` из урока 1. README и CHANGELOG, тег `v0.12.0`.

<div class="dp-done" data-id="m12-milestone" data-xp="100" data-label="Веха M12: security-джоба в CI"></div>

```mermaid
flowchart LR
  L["lint"] --> I["image: build, smoke, trivy image"]
  B["build: квизы, mkdocs --strict"] --> I
  S["security: gitleaks + trivy fs"] --> I
  I -->|"тег v*"| G["GHCR"]
```

## Постмортем (15 мин)

`notes/postmortem-m12.md` в формате blameless: хронология (коммит с токеном, «удаление», сообщение незнакомца, отзыв), сколько дней токен был публичным, почему не поймали раньше (нет хука, нет проверки в CI), что сделали и что изменим.

## Уборка

```bash
rm -rf ~/quest-m12 ~/leak-lab
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m12-06"></div>

## На собеседовании

??? question "Какие проверки безопасности вы бы добавили в CI/CD?"
    **Хороший ответ.** По возрастанию стоимости: поиск секретов (gitleaks) по всей истории; SCA — уязвимые зависимости (trivy, Dependabot); сканирование образа перед публикацией с блокировкой HIGH/CRITICAL; проверка IaC (trivy config, Checkov) на открытые порты и root; SAST (Semgrep, CodeQL); подпись образа (cosign) и проверка подписи в кластере; DAST (OWASP ZAP) на стенде. Плюс сам CI: минимальные права токена, actions по SHA, секреты прода только в защищённом окружении.

??? question "Как защитить ветку main?"
    **Хороший ответ.** Правила ветки (branch protection или rulesets в GitHub, protected branches в GitLab): изменения только через PR, обязательные зелёные проверки CI, минимум один аппрув, запрет force push и удаления ветки, по возможности подписанные коммиты и линейная история. Права на обход правил — только у минимального числа людей, и обход логируется.

??? question "Контейнер работает от root — это проблема? Что ещё укрепить в контейнере?"
    **Хороший ответ.** Да: при взломе приложения атакующий получает root в контейнере, а с ошибкой в ядре или лишними capabilities — шанс выйти на хост. Меры: `USER` не root в Dockerfile, в Kubernetes — `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities: drop: [ALL]`, seccomp `RuntimeDefault`, минимальный базовый образ без shell и пакетного менеджера, лимиты ресурсов, NetworkPolicy, Pod Security Standards `restricted`.

<div class="dp-done" data-id="m12-06"></div>

**Источники:** [gitleaks](https://github.com/gitleaks/gitleaks), [git filter-repo](https://github.com/newren/git-filter-repo), [Trivy: misconfiguration](https://trivy.dev/latest/docs/scanner/misconfiguration/), [GitHub: rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [Kubernetes: Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/), [OWASP Top 10 CI/CD Security Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/).
