# 2. Секреты: где хранить и что делать при утечке

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: как хранить секреты, ключ попал в Git, Vault и SOPS</span>

## Термин

- **Секрет** — всё, что даёт доступ: пароли БД, токены API и ботов, ключи облака (Key ID и Key Secret), приватные SSH-ключи, сертификаты с ключом, строки подключения с паролем.
- **Хранилище секретов** — сервис, который хранит секреты зашифрованными, выдаёт их по правам и пишет журнал, кто и когда читал: HashiCorp Vault (и его форк OpenBao), Cloud.ru Secret Management, Yandex Lockbox, секреты GitHub и GitLab CI.
- **SOPS + age** — шифрование значений прямо в YAML/JSON-файле. Файл можно хранить в Git: ключи видны, значения — нет. Расшифровать может только владелец приватного ключа age.
- **Ротация** — регулярная замена секрета на новый. **Отзыв (revoke)** — немедленное аннулирование утёкшего.
- **Динамические секреты** — Vault выдаёт пароль БД на час для конкретного приложения и сам его удаляет. Утечка такого пароля почти не опасна.

!!! example "Аналогия"
    Секрет в коде — ключ от квартиры под ковриком: удобно, пока о нём знает только хозяин. Хранилище секретов — банковская ячейка: ключ выдают по паспорту, в журнал пишут, кто приходил, а потерянный ключ блокируют одним звонком.

## Зачем

Боты сканируют публичный GitHub постоянно: токен облака, попавший в открытый репозиторий, находят за минуты и запускают на нём майнеры за ваш счёт. Удалить файл следующим коммитом не помогает — секрет остаётся в истории, форках и кэшах. Вопрос «как вы храните секреты?» задают почти на каждом собеседовании DevOps; HashiCorp Vault упоминается в 22 % вакансий нашей выборки hh.ru (71 из 325).

## Схема

```mermaid
flowchart TB
  subgraph bad ["❌ так нельзя"]
    A1["пароль в коде или .env в Git"]
    A2["ключ в Dockerfile: ENV, ARG"]
    A3["echo секрета в логе CI"]
  end
  subgraph good ["✅ так можно"]
    B1["секреты CI: GitHub Secrets, Environments"] --> App["приложение получает<br/>через env или файл"]
    B2["хранилище: Vault, Cloud.ru Secret Management"] --> App
    B3["SOPS + age: зашифровано в Git"] --> App
  end
```

**Что делать, если секрет утёк** — порядок важен:

```mermaid
flowchart LR
  L["утечка"] --> R["1. отозвать и выпустить новый"] --> C["2. проверить журнал: им пользовались?"] --> H["3. убрать из истории Git"] --> P["4. постмортем и защита: gitleaks"]
```

Сначала отзыв: пока вы чистите историю, ключом уже пользуются. Чистка истории без отзыва бесполезна — копия могла уйти в форк или кэш.

## Практика (3 ч)

### 1. Где у вас уже есть секреты

Пройдитесь по проекту и запишите в `notes/threat-model.md`:

| Секрет | Где хранится сейчас | Кто читает |
|---|---|---|
| токен бота Telegram (M11) | `monitoring/alertmanager/secrets/`, в `.gitignore` | Alertmanager |
| пароль Ansible Vault (M9) | файл вне репозитория | вы, CI |
| ключ сервисного аккаунта Cloud.ru (M8) | переменные окружения `TF_VAR_*` | Terraform |
| `GITHUB_TOKEN` | выдаётся GitHub на запуск | CI |

Проверка, что ничего не утекло в индекс: `git ls-files | grep -Ei 'secret|token|\.env|\.pem|id_rsa'` — пусто.

### 2. Секреты в GitHub Actions

Settings → Secrets and variables → Actions. Секреты маскируются в логах (`***`), не передаются в PR из форков и доступны только через `${{ secrets.NAME }}`. Для прода — **Environments** с отдельными секретами и обязательным подтверждением человека:

```yaml
jobs:
  deploy:
    environment: production          # секреты окружения + ручное одобрение
    steps:
      - run: ./deploy.sh
        env:
          API_TOKEN: ${{ secrets.API_TOKEN }}   # в env шага, а не в командной строке
```

Не передавайте секрет аргументом команды: аргументы видны в `ps` и могут попасть в лог. Не делайте `echo $SECRET | base64` — маскировка не узнает его в другой кодировке.

### 3. SOPS + age: зашифрованные файлы в Git

Установите [sops](https://github.com/getsops/sops/releases) и [age](https://github.com/FiloSottile/age/releases) (один бинарник каждый).

```bash
mkdir -p ~/.config/sops/age
age-keygen -o ~/.config/sops/age/keys.txt        # приватный ключ: только у вас, в Git — никогда
grep -o 'age1[0-9a-z]*' ~/.config/sops/age/keys.txt   # публичный ключ

cat > .sops.yaml <<'YML'
creation_rules:
  - path_regex: secrets/.*\.yaml$
    age: age1...ваш_публичный_ключ
YML

mkdir -p secrets
printf 'db_password: s3cr3t-demo\n' > secrets/prod.yaml
sops -e -i secrets/prod.yaml       # шифрует значения на месте
head -2 secrets/prod.yaml          # db_password: ENC[AES256_GCM,data:...]
sops -d secrets/prod.yaml          # расшифровка (ключ берётся из ~/.config/sops/age/keys.txt)
sops secrets/prod.yaml             # правка в редакторе с автоматическим шифрованием
```

В CI приватный ключ age кладут в секрет `SOPS_AGE_KEY` — один секрет вместо десяти. SOPS понимают Helm (плагин helm-secrets), Ansible (community.sops), Terraform (провайдер carlpett/sops) и Flux.

### 4. Хранилище в облаке: Cloud.ru Secret Management

В Cloud.ru Evolution секреты хранит сервис [Secret Management](https://cloud.ru/docs/scsm/ug/index): папки, версии секрета, шифрование ключом из Key Management, доступ по ролям `scsm.user` и `scsm.admin` для сервисного аккаунта, API с токеном IAM. Прочитайте [быстрый старт](https://cloud.ru/docs/scsm/ug/topics/quickstart) и запишите в заметки, как приложение на ВМ получало бы пароль БД: сервисный аккаунт с ролью `scsm.user` → токен → запрос версии секрета при старте. **В курсе сервис не подключаем** — достаточно схемы.

!!! warning "Частые ошибки"
    - **«Я удалил файл следующим коммитом».** Секрет остался в истории. Отозвать и только потом чистить.
    - **Секрет в образе.** `ENV PASSWORD=...` или `COPY .env` в Dockerfile — любой, кто скачал образ, видит его в `docker history` и `docker inspect`. Секреты — при запуске, а при сборке — `RUN --mount=type=secret`.
    - **Приватный ключ age или пароль Ansible Vault рядом с зашифрованным файлом.** Сейф с ключом, приклеенным к дверце.
    - **Секреты в Kubernetes Secret считаются зашифрованными.** Это base64, а не шифрование. Нужны RBAC, шифрование etcd или внешние хранилища (External Secrets, Sealed Secrets).

## Квиз

<div class="dp-quiz" data-quiz="m12-02"></div>

## На собеседовании

??? question "Как вы храните секреты в проекте?"
    **Хороший ответ.** Никогда в Git в открытом виде. В CI — секреты GitHub или GitLab на уровне окружений, прод — с ручным подтверждением. Для конфигов в репозитории — SOPS с age или KMS, расшифровка в пайплайне. В инфраструктуре побольше — Vault или облачный менеджер секретов: доступ по ролям, аудит, ротация, а лучше динамические секреты. Приложение получает секрет при запуске через переменные или файл, в образ секреты не запекаются. В Kubernetes — External Secrets Operator из Vault или облака.

??? question "Разработчик закоммитил ключ облака в публичный репозиторий. Ваши действия?"
    **Хороший ответ.** Первое — отозвать ключ и выпустить новый, обновить его там, где он используется. Второе — по журналу аудита облака проверить, пользовались ли ключом, и при необходимости удалить созданные злоумышленником ресурсы. Третье — убрать секрет из истории (`git filter-repo`, force push, попросить GitHub очистить кэш, проверить форки) — это вторично, потому что ключ уже недействителен. Четвёртое — постмортем без поиска виноватых и защита: pre-commit с gitleaks, сканирование в CI, push protection GitHub.

??? question "Чем Vault лучше переменных окружения в CI?"
    **Хороший ответ.** Централизованно: один источник для всех сервисов и окружений. Аудит: видно, кто и когда читал секрет. Тонкие политики доступа. Ротация и динамические секреты с коротким сроком жизни — утечка почти не опасна. Шифрование как сервис (transit). Минусы — ещё один критичный сервис, который нужно держать в HA и правильно «распечатывать» (unseal) после перезапуска.

<div class="dp-done" data-id="m12-02"></div>

**Источники:** [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html), [GitHub: секреты в Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions), [SOPS](https://getsops.io/docs/), [age](https://github.com/FiloSottile/age), [Docker: секреты при сборке](https://docs.docker.com/build/building/secrets/), [Cloud.ru Secret Management](https://cloud.ru/docs/scsm/ug/index), [HashiCorp Vault](https://developer.hashicorp.com/vault/docs/what-is-vault).
