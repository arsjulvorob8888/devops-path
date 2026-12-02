# 4. Сканеры уязвимостей: trivy

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">💸 0 ₽, нужен Docker</span> <span class="dp-chip">🎤 вопросы: CVE и CVSS, как проверяете образы, что делать с уязвимостью без исправления, SBOM</span>

## Термин

- **CVE** — публичный идентификатор уязвимости (`CVE-2024-6387` — regreSSHion в OpenSSH). **CVSS** — её оценка от 0 до 10; trivy переводит в уровни LOW, MEDIUM, HIGH, CRITICAL.
- **trivy** — открытый сканер Aqua Security. Один бинарник ищет: **уязвимости** в пакетах ОС и библиотеках (`vuln`), **ошибки конфигурации** в Dockerfile, Kubernetes, Helm, Terraform (`misconfig`), **секреты** в файлах (`secret`), **лицензии**.
- **Цели сканирования:** `trivy image` — готовый образ, `trivy fs` — каталог проекта (зависимости по lock-файлам), `trivy config` — только IaC, `trivy k8s` — работающий кластер.
- **`--ignore-unfixed`** — не показывать уязвимости, для которых ещё нет исправленной версии: чинить их пока нечем.
- **SBOM** (Software Bill of Materials) — список всех компонентов образа с версиями в формате CycloneDX или SPDX. Когда выходит новая CVE, по SBOM за секунду видно, где она у вас есть.
- **Исключение (ignore)** — осознанное решение «эту находку принимаем», с причиной и сроком пересмотра.

!!! example "Аналогия"
    trivy — техосмотр машины перед выездом: проверяет детали по базе отзывных кампаний (CVE), смотрит, правильно ли всё собрано (misconfig), и не забыли ли ключи в замке зажигания (секреты). SBOM — опись деталей: пришёл отзыв на тормозные колодки — сразу видно, на каких машинах они стоят.

## Зачем

90 % кода в образе — чужой: базовый образ, пакеты, библиотеки. Уязвимость в любой из них — ваша уязвимость. trivy уже стоит в джобе `image` курса с M6: HIGH и CRITICAL с готовым исправлением валят сборку. Сейчас добавим сканирование самого репозитория — зависимостей Python, Dockerfile, чарта, Terraform — ещё до сборки образа.

## Схема

```mermaid
flowchart LR
  R["репозиторий"] -->|"trivy fs: vuln, secret, misconfig"| G1{"HIGH/CRITICAL?"}
  G1 -->|"да"| X["❌ CI красный"]
  G1 -->|"нет"| B["docker build"]
  B -->|"trivy image"| G2{"HIGH/CRITICAL<br/>с исправлением?"}
  G2 -->|"да"| X
  G2 -->|"нет"| P["✅ публикация + SBOM"]
```

## Практика (2,5 ч)

Алиас, чтобы не писать длинную команду (база уязвимостей кэшируется в `~/.cache/trivy`):

```bash
alias trivy='docker run --rm -v "$PWD:/repo" -w /repo -v "$HOME/.cache/trivy:/root/.cache/trivy" -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:0.76.2'
```

### 1. Образ

```bash
trivy image --severity HIGH,CRITICAL python:3.9-slim-bullseye    # старый образ: десятки находок
trivy image --severity HIGH,CRITICAL --ignore-unfixed nginx:alpine
```

Сравните: у старого образа на Debian 11 много находок, у свежего alpine — единицы или ноль. Самая дешёвая мера безопасности — свежий минимальный базовый образ и регулярная пересборка.

### 2. Репозиторий целиком

```bash
cd ~/projects/DevOps-MyPath
trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --ignore-unfixed .
```

На репозитории курса 01.12.2026 нашлась одна находка:

```text
ansible/lab/Dockerfile (dockerfile)
Failures: 1 (HIGH: 1, CRITICAL: 0)
DS-0002 (HIGH): Specify at least 1 USER command in Dockerfile with non-root user as argument
```

Это учебная мишень Ansible из M9: внутри работают `sshd` и `systemd`, им нужен root, и контейнер живёт только в CI и локально. Значит, находку принимаем осознанно — но не глушим правило целиком.

### 3. Осознанное исключение

`.trivyignore.yaml` в корне репозитория:

```yaml
misconfigurations:
  - id: DS-0002
    paths:
      - "ansible/lab/Dockerfile"
    statement: "Учебная мишень Ansible (M9): sshd и systemd требуют root; контейнер живёт только в CI и локально."
    expired_at: 2027-06-01
```

```bash
trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --ignore-unfixed \
  --ignorefile .trivyignore.yaml --exit-code 1 .
echo $?        # 0
```

Исключение ограничено одним файлом, объяснено и истекает: 1 июня 2027 trivy снова начнёт падать, и решение придётся пересмотреть. Dockerfile сайта (`Dockerfile` в корне) проверку проходит: там `USER` не root с M6.

### 4. IaC отдельно

```bash
trivy config k8s/          # манифесты
trivy config charts/       # Helm-чарт рендерится и проверяется
trivy config infra/        # Terraform: открытые security group, публичные IP
```

Попробуйте сломать: поставьте в чарте `runAsNonRoot: false` или в Terraform правило входа `0.0.0.0/0` на порт 22 — и посмотрите, что скажет trivy.

### 5. SBOM

```bash
docker build -t devops-path:local .
trivy image --format cyclonedx --output sbom.cdx.json devops-path:local
trivy sbom sbom.cdx.json --severity HIGH,CRITICAL     # сканировать уже готовый SBOM
```

SBOM прикладывают к релизу. Российский контекст: требования ФСТЭК к безопасной разработке (ГОСТ Р 56939) и сертификации ПО тоже опираются на перечень заимствованных компонентов.

!!! warning "Частые ошибки"
    - **`--exit-code 1` без `--severity`.** CI падает от каждой LOW, команда начинает игнорировать сканер.
    - **Сканировать только при релизе.** Новые CVE выходят каждый день: образ, чистый вчера, сегодня уязвим. Сканируйте по расписанию (`schedule` в CI).
    - **Глушить находку без причины и срока.** Через год никто не помнит, почему её приняли.
    - **Тег `latest` в FROM.** Сегодня один образ, завтра другой — результат сканирования невоспроизводим. Закрепляйте версию, а лучше digest (урок 5).

!!! info "Разбор из практики курса"
    В [PR #8](https://github.com/arsjulvorob8888/devops-path/pull/8) и [PR #9](https://github.com/arsjulvorob8888/devops-path/pull/9) джоб CI «Docker-образ сайта» падал на `trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1`. Сборка образа и smoke-тест проходили.

    Образ сайта собран поверх базового Alpine: внутри чужие пакеты, nginx и библиотеки OpenSSL. **CVE** — публичный номер дыры в таком пакете. База trivy пополняется каждый день. Вчера у версии пакета не было HIGH с готовым исправлением, сегодня запись появилась, и тот же образ становится красным. Джоб запускается на каждом PR. Правка только текста в уроке образ не меняет, а проверка всё равно его сканирует.

    В PR #8 в базе ещё стояли `libcrypto3` и `libssl3` версии `3.5.9-r0`, CVE-2026-124709. Исправление уже лежало в репозитории Alpine: `3.5.9-r2`. Команда `apk add nginx` уже установленные библиотеки не поднимает.

    В PR #9 trivy показал 5 HIGH. `busybox` `1.37.0-r31` (вместе с `busybox-binsh` и `ssl_client`) — CVE-2026-140044, фикс `1.37.0-r32`. OpenSSL `3.5.9-r2` (`libcrypto3` и `libssl3`) — CVE-2026-107494, фикс `3.5.10-r0`. Слой с `apk` остался в кэше сборки: команда установки не запустилась снова, и в образе остались вчерашние пакеты.

    Лечение в обоих PR: `apk add --no-cache --upgrade` нужных пакетов. Новая строка в Dockerfile сбрасывает кэш слоя, и в образ попадают уже опубликованные версии.

    Живой сайт на Render — статический MkDocs. Этот nginx-образ он не запускает. Красный trivy останавливает CI, сайт при этом работает.

## Квиз

<div class="dp-quiz" data-quiz="m12-04"></div>

## На собеседовании

??? question "Как вы проверяете образы на уязвимости?"
    **Хороший ответ.** В CI после сборки запускаю `trivy image`. Сборка падает на HIGH и CRITICAL, если для находки уже есть исправление: `--severity HIGH,CRITICAL --ignore-unfixed --exit-code 1`. Лечение — обновить базовый образ или пакеты, например `apk add --no-cache --upgrade` нужных пакетов. Если слой сборки закэширован, строку установки меняют, иначе останутся старые версии. Когда фикса ещё нет, `--ignore-unfixed` такую находку не валит. Осознанный пропуск записывают в `.trivyignore`: обоснование и срок пересмотра, правило целиком не отключают.

??? question "Сканер нашёл CRITICAL в базовом образе, а исправления нет. Что делаете?"
    **Хороший ответ.** Оцениваю применимость: используется ли уязвимый компонент вообще и достижим ли он (уязвимость в `curl` не страшна, если curl в образе не вызывается, а лучше его просто удалить). Варианты: сменить базовый образ на минимальный (alpine, distroless, scratch), убрать лишние пакеты, обновиться, когда выйдет фикс. Если ничего не помогает — временное исключение с причиной и сроком, компенсирующие меры (сеть, права, WAF) и отслеживание. `--ignore-unfixed` в блокирующей проверке, но в отчёте такие находки видны.

??? question "Что такое SBOM и зачем он нужен?"
    **Хороший ответ.** Перечень всех компонентов ПО с версиями и лицензиями в машиночитаемом формате (CycloneDX, SPDX). Нужен, чтобы при появлении новой уязвимости, как Log4Shell, за минуты узнать, какие сервисы затронуты, без пересборки и ручного поиска. Генерируют trivy или syft при сборке, прикладывают к релизу и сканируют по расписанию.

??? question "Чем отличаются SAST, DAST и SCA?"
    **Хороший ответ.** SAST — статический анализ исходного кода на ошибки безопасности (Semgrep, SonarQube, CodeQL). DAST — тестирование работающего приложения снаружи, как атакующий (OWASP ZAP). SCA — анализ сторонних зависимостей на известные CVE и лицензии (trivy, Dependabot, Snyk). Плюс отдельно — сканирование IaC и секретов. В CI обычно начинают с SCA и секретов: дёшево и много пользы.

<div class="dp-done" data-id="m12-04"></div>

**Источники:** [Trivy](https://trivy.dev/latest/docs/), [Trivy: фильтрация и .trivyignore.yaml](https://trivy.dev/latest/docs/configuration/filtering/), [Trivy: SBOM](https://trivy.dev/latest/docs/supply-chain/sbom/), [CVE](https://www.cve.org/), [CVSS](https://www.first.org/cvss/), [Банк данных угроз ФСТЭК](https://bdu.fstec.ru/), [OWASP Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html).
