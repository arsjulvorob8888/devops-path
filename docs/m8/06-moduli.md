# 6. Модули Terraform

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: что такое модуль и зачем, версия модуля из Git, изменить модуль для одного проекта</span>

## Термин

- **Модуль** — каталог с `.tf` файлами. Каталог, где вы запускаете `terraform`, — **корневой модуль**. Он вызывает **дочерние** блоком `module "имя" { source = … }`.
- **Интерфейс модуля** — его `variable` (входы) и `output` (выходы). Внутренности скрыты: потребитель знает только входы и выходы.
- **`source`**: локальный путь `./modules/vm`, Git `git::https://github.com/org/tf-modules.git//vm?ref=v1.2.0`, реестр `namespace/name/provider` с `version`.
- **Версия модуля** фиксируется тегом Git (`?ref=v1.2.0`) или `version` в реестре. Без фиксации новый коммит в модуле молча изменит ваш прод.
- **Композиция**: модуль `network` отдаёт `subnet_id`, модуль `vm` его принимает. Модули не должны знать друг о друге, их связывает корневой модуль.

!!! example "Аналогия"
    Модуль — типовой проект дома: на входе этажность и цвет фасада, на выходе адрес. Застройщик (корневой модуль) ставит по одному проекту десяток домов, а проект версионирован: «серия П-44, ревизия 3».

## Зачем

В `infra/` курса ВМ описана один раз в `modules/vm` (интерфейс, IP, диск, ВМ, cloud-init) и вызывается дважды через `for_each`. Без модуля пришлось бы копировать восемь ресурсов на каждую ВМ.

## Схема

```mermaid
flowchart TB
  R["корневой модуль infra/"] -->|"for_each = var.vms"| M1["module.vm[bastion]"]
  R --> M2["module.vm[mirror]"]
  M1 --> N1["interface + IP + disk + vm"]
  M2 --> N2["interface + IP + disk + vm"]
  R --> SG["VPC, подсеть, группы безопасности"]
  SG -. "subnet_id, security_group" .-> M1
  SG -. " " .-> M2
```

## Практика (5 ч)

1. **Свой модуль сети** в проекте урока 5 — файл `modules/net/main.tf`:

```hcl
variable "name" { type = string }
variable "cidr" { type = string }
variable "zones" {
  type    = list(string)
  default = ["ru.AZ-1", "ru.AZ-2"]
}

resource "terraform_data" "subnet" {
  for_each = toset(var.zones)
  input = {
    name = "${var.name}-${each.key}"
    cidr = cidrsubnet(var.cidr, 8, index(var.zones, each.key) + 1)
  }
}

output "subnets" { value = { for z, s in terraform_data.subnet : z => s.output.cidr } }
```

В корневом модуле: `module "net" { source = "./modules/net"  name = local.prefix  cidr = "10.10.0.0/16" }` и `output "subnets" { value = module.net.subnets }`. После `terraform init` и `apply` вы получите `ru.AZ-1 = 10.10.1.0/24`, `ru.AZ-2 = 10.10.2.0/24` — мы проверили.

2. **Разберите `infra/modules/vm`** курса: какие входы обязательные, что модуль возвращает, почему публичный IP через `count = var.public ? 1 : 0`.
3. **Версия из Git.** Вынесите `modules/net` в отдельный репозиторий `tf-modules`, поставьте тег `v1.0.0` и подключите: `source = "git::https://github.com/<логин>/tf-modules.git//net?ref=v1.0.0"`. Выполните `terraform init -upgrade`.
4. **Изменение для одного проекта.** Добавьте во входы модуля `vm` переменную `extra_disk_size` со значением по умолчанию `0` и ресурс диска с `count = var.extra_disk_size > 0 ? 1 : 0`. Проекты, которые её не передают, не изменятся — проверьте планом.

!!! warning "Частые ошибки"
    - **`source` без версии.** Модуль из ветки `main` меняется под ногами. Только тег или `version`.
    - **Провайдер внутри модуля** с настройками (`provider "cloudru" { project_id = … }`). Модуль объявляет только `required_providers`, настройку передаёт корневой модуль.
    - **«Модуль на один ресурс».** Обёртка без логики только усложняет. Модуль — когда есть повторение или граница ответственности.
    - **Забыли `terraform init`** после добавления модуля или смены `source` — `Module not installed`.

## Квиз

<div class="dp-quiz" data-quiz="m8-06"></div>

## На собеседовании

??? question "Что такое модуль в Terraform и для чего он нужен?"
    **Хороший ответ.** Модуль — набор ресурсов в каталоге с входами (`variable`) и выходами (`output`). Нужен, чтобы не копировать код: одна проверенная реализация «ВМ с диском и IP» или «сеть с подсетями» переиспользуется в разных окружениях и проектах, стандартизирует именование и безопасность, скрывает детали. Модули версионируются и тестируются отдельно.

??? question "Как задать версию модуля, который хранится в Git?"
    **Хороший ответ.** Через параметр `ref` в `source`: `git::https://github.com/org/modules.git//path?ref=v1.2.0`. Лучше тег по SemVer, можно и хеш коммита для полной неизменяемости. Для модулей из реестра — аргумент `version = "~> 1.2"`. После смены — `terraform init -upgrade`.

??? question "Как изменить модуль, создающий ВМ, чтобы добавить диск только для проекта Б, не затрагивая проект А?"
    **Хороший ответ.** Добавить в модуль необязательную переменную (`extra_disk_size = 0` или `extra_disks = []`) и ресурс диска с `count` или `for_each` по ней — значение по умолчанию ничего не создаёт. Выпустить новую версию модуля. Проект Б переходит на неё и передаёт размер, проект А либо остаётся на старой версии, либо обновляется, и план показывает «No changes».

<div class="dp-done" data-id="m8-06"></div>

**Источники:** [Terraform: модули](https://developer.hashicorp.com/terraform/language/modules), [Module sources](https://developer.hashicorp.com/terraform/language/modules/sources), [Модуль vm курса](https://github.com/arsjulvorob8888/devops-path/tree/main/infra/modules/vm).
