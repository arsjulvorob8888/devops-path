# 5. Переменные, outputs, locals, count и for_each

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">🎮 игра «Угадай команду Terraform» · +30 XP</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: count vs for_each, как хранить переменные</span>

## Термин

- **`variable`** — вход модуля: `type`, `default`, `description`, `validation`, `sensitive`. Значения приходят из `-var`, файлов `*.tfvars` (`terraform.tfvars` подхватывается сам), переменных окружения `TF_VAR_имя` или из `default`.
- **`output`** — результат: адрес бастиона, ID сети. Видны после `apply` и в `terraform output`, их читают другие модули и CI.
- **`locals`** — вычисляемые значения внутри модуля: префиксы имён, общие метки.
- **`data`** — чтение существующего объекта без управления им: список зон, образ Ubuntu, конфигурации ВМ (`cloudru_evolution_compute_image_collection`).
- **`count`** — N копий ресурса, адресуются **по номеру**: `disk[0]`, `disk[1]`. Удобно для «есть/нет»: `count = var.enable_nat ? 1 : 0`.
- **`for_each`** — по копии на **ключ** map или set: `vm["bastion"]`, `vm["mirror"]`. Удаление одного ключа не трогает остальные.
- **Выражения**: `for` (`[for n, vm in var.vms : n if vm.public]`), условие `? :`, функции `cidrsubnet`, `templatefile`, `lookup`, `merge`.

!!! example "Аналогия"
    `count` — места в зале по номерам: если первый зритель ушёл, все пересаживаются на одно кресло вперёд. `for_each` — места по именным табличкам: ушёл один — остальные сидят там же.

## Зачем

Один и тот же код должен поднимать dev и prod с разными размерами — для этого переменные. А главная ловушка новичка — `count` по списку имён, из-за которой добавление одной ВМ пересоздаёт все. Её разбирают в [квесте](09-kvest-incident.md).

## Схема

```mermaid
flowchart LR
  V["variables<br/>tfvars, TF_VAR_*, -var"] --> L["locals<br/>prefix = dp-dev"]
  D["data<br/>образы, зоны"] --> R
  L --> R["resources<br/>for_each = var.vms"]
  R --> O["outputs<br/>bastion_public_ip"]
```

## Практика (5 ч)

```bash
mkdir -p ~/tf-vars/modules/net && cd ~/tf-vars
cat > main.tf <<'TF'
variable "env" {
  type    = string
  default = "dev"
  validation {
    condition     = contains(["dev", "prod"], var.env)
    error_message = "env: только dev или prod."
  }
}

variable "vms" {
  type = map(object({ size = string, public = bool }))
  default = {
    bastion = { size = "small", public = true }
    mirror  = { size = "small", public = false }
  }
}

variable "db_password" {
  type      = string
  sensitive = true
  default   = "only-for-lab"
}

locals {
  prefix = "dp-${var.env}"
  public = [for name, vm in var.vms : name if vm.public]
}

resource "terraform_data" "vm" {
  for_each = var.vms
  input    = { name = "${local.prefix}-${each.key}", size = each.value.size }
}

resource "terraform_data" "disk" {
  count = var.env == "prod" ? 2 : 1
  input = "${local.prefix}-disk-${count.index}"
}

module "net" {
  source = "./modules/net"
  name   = local.prefix
  cidr   = "10.10.0.0/16"
}

output "vm_names" { value = [for vm in terraform_data.vm : vm.output.name] }
output "public" { value = local.public }
output "subnets" { value = module.net.subnets }
output "db_password" {
  value     = var.db_password
  sensitive = true
}
TF
```

```bash
terraform init && terraform apply
terraform output                     # db_password = <sensitive>
terraform output -raw db_password    # sensitive скрывает значение в выводе, но не в state
terraform plan -var env=prod         # count даст второй диск, имена сменятся
terraform plan -var env=stage        # validation: «env: только dev или prod.»
TF_VAR_env=prod terraform plan       # то же через переменную окружения
```

Задания:

1. Добавьте в `var.vms` ВМ `monitor` и посмотрите план: `1 to add`, остальные не тронуты — это `for_each`.
2. Перепишите `vm` на `count = length(local.names)` по списку имён и добавьте имя **в начало** списка. Сколько ресурсов хочет пересоздать план? Запишите вывод.
3. Посмотрите в `infra/variables.tf` курса, как сделаны проверки `admin_cidr` (только `/32`) и `subnet_cidr`.
4. Сыграйте в игру ниже.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="tf"></div>

!!! warning "Частые ошибки"
    - **`count` по списку, который меняется.** Удаление или вставка в середину сдвигает индексы — Terraform пересоздаёт «соседей». Для именованных объектов — `for_each`.
    - **`for_each` по значениям, известным только после apply.** Ключи должны быть известны на этапе plan.
    - **`sensitive = true` как защита секрета.** Это только скрытие в выводе: в state значение лежит открыто.
    - **Секреты в `default`.** Значения по умолчанию попадают в Git. Секрет — через `TF_VAR_…` из менеджера секретов.

## Квиз

<div class="dp-quiz" data-quiz="m8-05"></div>

## На собеседовании

??? question "Чем отличается count от for_each?"
    **Хороший ответ.** `count` создаёт N копий с адресами по индексу `[0]`, `[1]`. Если удалить элемент из середины списка, индексы сдвигаются и Terraform изменит или пересоздаст последующие ресурсы. `for_each` принимает map или set и адресует копии по ключу `["bastion"]`: добавление или удаление ключа трогает только его. `count` хорош для «0 или 1» и одинаковых копий, `for_each` — для именованных объектов. Миграция с `count` на `for_each` без пересоздания — блоки `moved`.

??? question "Как хранить переменные в Terraform?"
    **Хороший ответ.** Объявления — в `variables.tf` с типом, описанием и `validation`. Несекретные значения — в `*.tfvars` по окружениям (`dev.tfvars`, `prod.tfvars`) в Git. Секреты — не в tfvars в Git, а через `TF_VAR_имя` из секретов CI или менеджера секретов (Vault, Lockbox), либо читаются data source из хранилища секретов. Помечать `sensitive = true`, помня, что в state они всё равно есть.

<div class="dp-done" data-id="m8-05"></div>

**Источники:** [Variables](https://developer.hashicorp.com/terraform/language/values/variables), [for_each](https://developer.hashicorp.com/terraform/language/meta-arguments/for_each), [count](https://developer.hashicorp.com/terraform/language/meta-arguments/count), [Data sources](https://developer.hashicorp.com/terraform/language/data-sources), [Cloud.ru: справочник провайдера](https://cloud.ru/docs/terraform-evolution/ug/index).
