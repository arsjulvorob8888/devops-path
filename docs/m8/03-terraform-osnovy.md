# 3. Terraform: HCL, провайдеры, init → plan → apply

<span class="dp-chip">⏱ 7 ч</span> <span class="dp-chip">💸 0 ₽ (локальные ресурсы, без облака)</span> <span class="dp-chip">🎤 вопросы: инфраструктура как код, что содержит код Terraform, Ansible vs Terraform</span>

## Термин

- **Infrastructure as Code (IaC)** — инфраструктура описана в файлах, лежит в Git, проходит ревью и CI, создаётся одной командой и одинаково каждый раз.
- **Terraform** — декларативный инструмент IaC: вы описываете **желаемое** состояние, Terraform сам считает разницу с текущим и выполняет нужные вызовы API. **OpenTofu** — открытый форк Terraform под управлением Linux Foundation, команды почти те же (`tofu`).
- **HCL** — язык конфигурации. Основные блоки: `terraform` (версии, backend), `provider` (подключение к API), `resource` (что создать), `data` (что прочитать), `variable`, `output`, `locals`, `module`.
- **Провайдер** — плагин, который знает API конкретной платформы: `cloudru/cloud`, `yandex-cloud/yandex`, `hashicorp/local`. Скачивается при `terraform init`, версия фиксируется в `.terraform.lock.hcl`.
- **Цикл работы**: `init` (провайдеры и backend) → `fmt` и `validate` (стиль и синтаксис) → `plan` (что изменится) → `apply` (выполнить) → `destroy` (удалить всё).
- **Адрес ресурса** — `тип.имя`, например `cloudru_evolution_vpc_vpc.lab`. По нему ресурс находят в state и в плане.
- **Пересоздание** — некоторые поля нельзя поменять на месте. План покажет `must be replaced` и `# forces replacement`: ресурс удалят и создадут заново.

!!! example "Аналогия"
    Terraform — прораб с чертежом. Вы рисуете, каким должен быть дом, прораб сверяет с тем, что уже построено, и пишет смету: «пристроить веранду, перекрасить забор, снести сарай». `plan` — смета, `apply` — стройка по смете. Ручная переделка дома в обход чертежа — путь к сюрпризам на следующей смете.

## Зачем

Terraform упоминается в 35 % вакансий нашей выборки hh.ru. Сеть и ВМ, которые вы в M1 и M3 создавали кликами, в Terraform создаются, меняются и удаляются за одну команду, а история изменений лежит в Git.

## Схема

```mermaid
flowchart LR
  C["*.tf в Git"] --> I["terraform init<br/>провайдеры, backend"]
  I --> P["terraform plan<br/>код vs state vs облако"]
  S[("state")] --> P
  P -->|"+ создать ~ изменить - удалить"| A["terraform apply"]
  A --> API["API облака"]
  A --> S
```

## Практика (6 ч)

### 1. Установка (1 ч)

Скачайте Terraform 1.17 для Windows и Linux (WSL2) с [releases.hashicorp.com](https://releases.hashicorp.com/terraform/). Если сайт недоступен из России, используйте [зеркало Yandex Cloud](https://hashicorp-releases.yandexcloud.net/terraform/) или [OpenTofu](https://opentofu.org/docs/intro/install/).

```bash
cd /tmp && curl -fsSLO https://hashicorp-releases.yandexcloud.net/terraform/1.17.2/terraform_1.17.2_linux_amd64.zip
unzip -o terraform_1.17.2_linux_amd64.zip terraform && sudo mv terraform /usr/local/bin/
terraform version        # Terraform v1.17.2
```

Провайдеры тоже могут не скачиваться из России. Положите в `~/.terraformrc` зеркала (файл `infra/terraformrc.example` в репозитории курса): провайдер Cloud.ru — из `evo-tf-provider-generic.ar.cloud.ru`, провайдеры HashiCorp — из `terraform-mirror.yandexcloud.net`. Мы проверили этот файл: `terraform init` поставил `cloudru/cloud` 2.1.7 и `hashicorp/local` 2.9.1.

### 2. Первый проект без облака (2 ч)

```bash
mkdir -p ~/tf-hello && cd ~/tf-hello
cat > main.tf <<'TF'
terraform {
  required_version = ">= 1.10"
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
  }
}

resource "local_file" "hello" {
  filename = "${path.module}/out/hello.txt"
  content  = "Привет из Terraform, ${terraform.workspace}!\n"
}

resource "terraform_data" "vm" {
  input = { name = "dp-lab-bastion", size = "1 vCPU / 1 ГБ" }
}

output "file" {
  value = local_file.hello.filename
}
TF
terraform init && terraform fmt && terraform validate
terraform plan            # Plan: 2 to add, 0 to change, 0 to destroy.
terraform apply           # yes
cat out/hello.txt
```

### 3. Изменение и пересоздание (1,5 ч)

Поменяйте текст в `content` и выполните `terraform plan`. Вы увидите `must be replaced` и `# forces replacement`: у `local_file` содержимое не меняется на месте. Так же в Cloud.ru пересоздаются подсеть при смене адреса или ВМ при смене неизменяемых полей. Привычка: **всегда читать план до apply**, особенно строки с `-` и `-/+`.

### 4. Уборка и выводы (1,5 ч)

`terraform destroy`, затем запишите в `notes/terraform.md`: что делает каждая команда, что лежит в `.terraform/`, зачем коммитить `.terraform.lock.hcl` и никогда — `terraform.tfstate`.

!!! warning "Частые ошибки"
    - **`apply` без чтения плана.** Пересоздание базы или подсети в плане легко пропустить. Сохраняйте план: `plan -out=tfplan`, затем `apply tfplan`.
    - **Нет `required_providers` с версией.** Через месяц `init` скачает новую мажорную версию с другим поведением. С зеркалом Cloud.ru версия обязательна.
    - **Правки руками в консоли** после Terraform. Следующий `plan` захочет «вернуть как было» (дрейф, урок 8).
    - **`terraform.tfstate` в Git.** В нём бывают пароли и ключи в открытом виде (урок 4).

## Квиз

<div class="dp-quiz" data-quiz="m8-03"></div>

## На собеседовании

??? question "Как ты понимаешь концепцию «инфраструктура как код»?"
    **Хороший ответ.** Инфраструктура описывается в файлах, которые хранятся в Git, проходят ревью и CI и применяются автоматически. Это даёт воспроизводимость (одинаковые dev и prod), историю и откат изменений, документацию «из коробки», скорость и меньше ручных ошибок. Декларативный подход (Terraform) описывает желаемое состояние, а инструмент сам вычисляет шаги. Важно не править руками в обход кода, иначе появляется дрейф.

??? question "Что содержит код Terraform?"
    **Хороший ответ.** Блок `terraform` с версией и `required_providers`, `backend` для state. Блоки `provider` с настройками подключения. `resource` — создаваемые объекты, `data` — чтение существующих. `variable` — входные параметры, `output` — результаты, `locals` — вычисляемые значения, `module` — переиспользуемые наборы ресурсов. Плюс `.terraform.lock.hcl` с версиями провайдеров и файлы `*.tfvars` со значениями переменных, которые не коммитят, если там секреты.

??? question "Чем Ansible отличается от Terraform и когда нужны оба?"
    **Хороший ответ.** Terraform создаёт и удаляет инфраструктуру (сети, ВМ, базы, DNS) через API облака и хранит state. Ansible настраивает уже существующие машины: пакеты, конфиги, сервисы — по SSH, без state, идемпотентными модулями. Вместе: Terraform поднимает ВМ и отдаёт их адреса, Ansible (M9) их настраивает. Для неизменяемой инфраструктуры часть настройки уходит в образ или cloud-init.

<div class="dp-done" data-id="m8-03"></div>

**Источники:** [Terraform: язык конфигурации](https://developer.hashicorp.com/terraform/language), [terraform plan](https://developer.hashicorp.com/terraform/cli/commands/plan), [terraform_data](https://developer.hashicorp.com/terraform/language/resources/terraform-data), [CLI config: provider_installation](https://developer.hashicorp.com/terraform/cli/config/config-file), [Cloud.ru: быстрый старт Terraform](https://cloud.ru/docs/terraform-evolution/ug/topics/quickstart), [Yandex Cloud: начало работы с Terraform](https://yandex.cloud/ru/docs/tutorials/infrastructure-management/terraform-quickstart), [OpenTofu](https://opentofu.org/docs/intro/install/).
