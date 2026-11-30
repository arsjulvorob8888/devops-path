# 4. State, remote backend в Object Storage и блокировки

<span class="dp-chip">⏱ 7 ч</span> <span class="dp-chip">💸 0 ₽ (локальный S3 в Docker), по желанию — бакет Cloud.ru</span> <span class="dp-chip">🎤 вопросы: что такое state, backend, locking, где хранить, что делать при потере</span>

## Термин

- **State** (`terraform.tfstate`) — JSON, где Terraform помнит, какой ресурс кода соответствует какому объекту в облаке (ID, атрибуты). Без state Terraform не знает, что уже создано, и попытается создать всё заново.
- **Backend** — где лежит state. По умолчанию `local` (файл рядом с кодом). Для команды — **remote**: S3-совместимое хранилище (Cloud.ru Object Storage, Yandex Object Storage), Terraform Cloud, PostgreSQL, Consul.
- **Блокировка** (locking) — пока идёт `apply`, второй запуск не может писать в тот же state. У S3 backend это файл `<key>.tflock` при `use_lockfile = true`. Старый способ через DynamoDB устарел.
- **Версионирование бакета** — каждая запись state сохраняет прошлую версию. Это главный способ восстановиться после порчи.
- **Чувствительные данные в state** — пароли баз, ключи и `sensitive`-значения лежат там **открытым текстом**. State — секрет.
- **Команды**: `terraform state list|show|mv|rm`, `terraform init -migrate-state` (перенос в новый backend), `terraform force-unlock <ID>` (снять зависшую блокировку).

!!! example "Аналогия"
    State — опись имущества на складе: «стеллаж 3 — коробка №12345». Без описи кладовщик не знает, что уже лежит, и закажет всё повторно. Remote backend — опись в общем сейфе, а не в кармане одного кладовщика. Блокировка — табличка «идёт инвентаризация» на двери.

## Зачем

На собеседованиях про state спрашивают всегда: что это, где хранить, зачем блокировки, что делать при потере. Веха M8 требует remote state в Object Storage.

## Схема

```mermaid
sequenceDiagram
  participant A as apply №1 (вы)
  participant B as plan №2 (CI)
  participant S as S3: lab/terraform.tfstate
  A->>S: создать lab/terraform.tfstate.tflock
  B->>S: создать .tflock
  S-->>B: 412 — уже есть
  Note over B: Error acquiring the state lock
  A->>S: записать новый state, удалить .tflock
```

## Практика (6 ч)

### 1. Заглянуть в state (1 ч)

В проекте из урока 3: `terraform apply`, затем

```bash
terraform state list                  # local_file.hello, terraform_data.vm
terraform state show terraform_data.vm
grep -c '"type"' terraform.tfstate    # это обычный JSON — читать можно, править руками нельзя
```

### 2. S3 backend без облака (2,5 ч)

Поднимем S3-совместимое хранилище SeaweedFS в Docker — тот же протокол, что у Object Storage Cloud.ru:

```bash
docker run -d --name s3lab -p 127.0.0.1:8333:8333 chrislusf/seaweedfs:latest server -s3 -dir=/data
curl -X PUT http://127.0.0.1:8333/tfstate          # создать бакет
mkdir -p ~/tf-state && cd ~/tf-state
cat > main.tf <<'TF'
terraform {
  backend "s3" {
    bucket                      = "tfstate"
    key                         = "lab/terraform.tfstate"
    region                      = "ru-central-1"
    endpoints                   = { s3 = "http://127.0.0.1:8333" }
    use_path_style              = true
    use_lockfile                = true
    skip_region_validation      = true
    skip_credentials_validation = true
    skip_requesting_account_id  = true
    skip_metadata_api_check     = true
  }
}

resource "terraform_data" "vm" {
  input = { name = "dp-lab-bastion" }
}

resource "terraform_data" "slow" {
  triggers_replace = timestamp()
  provisioner "local-exec" {
    command = "sleep 15"
  }
}
TF
export AWS_ACCESS_KEY_ID=lab AWS_SECRET_ACCESS_KEY=lab-secret   # учебные значения
terraform init && terraform apply -auto-approve
curl -s "http://127.0.0.1:8333/tfstate?list-type=2" | grep -o '<Key>[^<]*'
```

**Блокировка.** Запустите `terraform apply -auto-approve` в одном терминале и сразу `terraform plan` во втором. Мы проверили: второй падает с `Error acquiring the state lock`, `StatusCode: 412`, в `Lock Info` — ID и `OperationTypeApply`, а в бакете на время apply появляется `lab/terraform.tfstate.tflock`.

### 3. Тот же backend в Cloud.ru (по желанию, 1,5 ч)

Создайте бакет `<логин>-tfstate` с **версионированием** в Object Storage, ключ — по [уроку 2](02-cloudru-evolution.md). Отличия от локального варианта: `endpoints = { s3 = "https://s3.cloud.ru" }`, без `use_path_style`, ключ `AWS_ACCESS_KEY_ID="<tenant_id>:<key_id>"`. Перенос локального state: `terraform init -migrate-state`.

### 4. Учебная авария (1 ч)

Удалите локальный `terraform.tfstate` в проекте урока 3 и выполните `terraform plan`: Terraform хочет создать всё заново, хотя файл `out/hello.txt` существует. Так выглядит потеря state. Восстановление: из версии бакета, из `terraform.tfstate.backup` или `terraform import` (урок 8).

!!! warning "Частые ошибки"
    - **State в Git.** Пароли в открытом виде и конфликты при слиянии. В `.gitignore`: `*.tfstate`, `*.tfstate.*`.
    - **Бакет без версионирования.** Испорченный state нечем откатить.
    - **`force-unlock` «чтобы не мешало».** Снимайте блокировку только убедившись, что другой apply действительно умер.
    - **Ключи backend в блоке `backend`.** Только переменные окружения или `-backend-config` из секретов CI.
    - **Один state на всё.** Большой state — долгий plan и большой радиус поражения. Делите по окружениям и слоям: сеть, данные, приложения.

## Квиз

<div class="dp-quiz" data-quiz="m8-04"></div>

## На собеседовании

??? question "Что такое state и зачем remote backend и locking?"
    **Хороший ответ.** State — сопоставление ресурсов из кода реальным объектам с их ID и атрибутами. По нему Terraform считает план. Локальный файл не годится для команды: у каждого своя копия, нет истории, легко потерять. Remote backend (S3-совместимое хранилище с версионированием, Terraform Cloud) даёт общий state, историю и шифрование, а блокировка не даёт двум apply одновременно записать state и испортить его.

??? question "Как правильно настроить S3 для хранения state?"
    **Хороший ответ.** Отдельный приватный бакет, версионирование, шифрование на стороне сервера, запрет публичного доступа, доступ только сервисному аккаунту CI и администраторам. Блокировка — `use_lockfile = true`. Отдельный ключ (`key`) на каждое окружение и слой. Lifecycle для старых версий, чтобы не копились бесконечно. Ключи — через переменные окружения.

??? question "Что делать, если state повреждён или потерян?"
    **Хороший ответ.** Остановить все apply. Если бакет версионирован — откатить объект на последнюю целую версию. Есть `terraform.tfstate.backup` — использовать его. Если state потерян совсем — заново импортировать ресурсы (`import`-блоки или `terraform import`) по их ID, затем `plan` должен показать «No changes». Потом — разбор: почему не было версионирования и блокировки.

??? question "Где Terraform хранит свой state? Какой backend лучше?"
    **Хороший ответ.** По умолчанию в `terraform.tfstate` в рабочем каталоге. Лучший backend — тот, где есть надёжное хранение, версионирование, блокировка и контроль доступа в вашей инфраструктуре. В российских облаках это S3 backend на Object Storage с `use_lockfile`; в HashiCorp-экосистеме — HCP Terraform; ещё бывают `pg` и Consul.

<div class="dp-done" data-id="m8-04"></div>

**Источники:** [Terraform: state](https://developer.hashicorp.com/terraform/language/state), [Backend s3](https://developer.hashicorp.com/terraform/language/backend/s3), [Чувствительные данные в state](https://developer.hashicorp.com/terraform/language/state/sensitive-data), [Cloud.ru: AWS CLI для Object Storage](https://cloud.ru/docs/s3e/ug/topics/tools__aws-cli), [Yandex Cloud: state в Object Storage](https://yandex.cloud/ru/docs/tutorials/infrastructure-management/terraform-state-storage), [SeaweedFS](https://github.com/seaweedfs/seaweedfs).
