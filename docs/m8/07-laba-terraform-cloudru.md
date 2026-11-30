# 7. Лаба: сеть, бастион и зеркало сайта в Cloud.ru через Terraform

<span class="dp-chip">⏱ 8 ч</span> <span class="dp-chip">💸 ≈ 1,4 ₽/ч в облаке (две ВМ и два IP), проверка без облака — 0 ₽</span> <span class="dp-chip">🧪 лаба · +50 XP</span> <span class="dp-chip">🎤 вопрос: как тестировать Terraform</span>

## Термин

- **Каталог `infra/`** в репозитории курса — готовый код лабы: VPC, подсеть, группы безопасности бастиона и зеркала, модуль `vm` для двух ВМ, необязательный SNAT-шлюз, remote state в Object Storage.
- **`terraform test`** — встроенные тесты: файлы `*.tftest.hcl` с блоками `run` и `assert`. С **`mock_provider`** план считается без облака и без ключей.
- **cloud-init** — первичная настройка ВМ при первом запуске: пользователь, SSH-ключ, пакеты, команды. В лабе ставит Docker и запускает образ сайта `ghcr.io/…/devops-path:0.7.0` из M7.
- **Критерий готовности**: после `apply` повторный `terraform plan` пишет `No changes`.

!!! example "Аналогия"
    `terraform test` с моком — репетиция спектакля без зрителей и декораций: проверяем, что актёры знают текст. `apply` в облаке — премьера, за билеты на которую платите вы.

## Зачем

Это веха M8 и строка для резюме: «инфраструктура лабораторного стенда в Cloud.ru описана в Terraform, state в Object Storage, тесты в CI». Код проверяется в CI курса на каждом push без облака.

## Схема: что создаёт `infra/`

```mermaid
flowchart TB
  VPC["cloudru_evolution_vpc_vpc.lab"] --> SUB["compute_subnet.lab<br/>10.10.1.0/24, ru.AZ-1"]
  SGB["security_group.bastion<br/>22 ← admin_cidr"] --> MB
  SGW["security_group.web<br/>22 ← SG bastion, 8080 ← admin_cidr"] --> MM
  SUB --> MB["module.vm[bastion]<br/>nic + ip + disk + vm"]
  SUB --> MM["module.vm[mirror]<br/>nic + ip + disk + vm + Docker"]
  NAT["nat_gateway (enable_nat)"] -.-> VPC
```

## Практика (7 ч)

### 1. Проверка без облака — бесплатно (2 ч)

```bash
git clone https://github.com/arsjulvorob8888/devops-path && cd devops-path/infra
cp terraformrc.example ~/.terraformrc
terraform fmt -check -recursive
terraform init -backend=false
terraform validate          # Success! The configuration is valid.
terraform test              # Success! 2 passed, 0 failed.
```

Тест `plan_lab` проверяет, что ВМ две, SSH на бастион открыт только для `admin_cidr`, SSH на зеркало — только из группы бастиона, HTTP — только админу. Тест `reject_open_ssh` убеждается, что `admin_cidr = "0.0.0.0/0"` отклоняется проверкой переменной. Мы прогнали это локально на Terraform 1.17.2 и провайдере 2.1.7: validate и оба теста проходят, облако не нужно.

Без ключей `terraform plan` в облако не пойдёт: провайдеру нужны `AUTH_KEY_ID` и `AUTH_SECRET`.

### 2. Запуск в облаке (по желанию, 3 ч, ≈ 5 ₽)

1. Ключи и проект — из [урока 2](02-cloudru-evolution.md), бакет state — из [урока 4](04-state-i-backend.md). В `versions.tf` поменяйте `bucket` на свой.
2. Найдите ID образа и имя конфигурации через data sources в отдельном файле `lookup.tf`:

```hcl
data "cloudru_evolution_compute_flavor_collection" "all" { project_id = var.project_id }
data "cloudru_evolution_compute_image_collection" "all" { project_id = var.project_id }
output "flavors" { value = [for f in data.cloudru_evolution_compute_flavor_collection.all.flavors : "${f.name}: ${f.cpu} vCPU / ${f.ram}"] }
output "images" { value = [for i in data.cloudru_evolution_compute_image_collection.all.images : "${i.id} ${i.name}"] }
```

3. Заполните `terraform.tfvars` из `terraform.tfvars.example` (он в `.gitignore`).
4. Запуск:

```bash
export AUTH_KEY_ID="<key_id>"; read -rs AUTH_SECRET; export AUTH_SECRET
export AWS_ACCESS_KEY_ID="<tenant_id>:<key_id>"; read -rs AWS_SECRET_ACCESS_KEY; export AWS_SECRET_ACCESS_KEY
terraform init
terraform plan -out=tfplan        # прочитайте: Plan: 17 to add (18 с enable_nat), 0 to destroy
terraform apply tfplan
terraform plan                    # No changes — критерий вехи
ssh -J ubuntu@$(terraform output -raw bastion_public_ip) ubuntu@<private_ip зеркала>
curl -sI "$(terraform output -raw mirror_url)" | head -3
```

5. **Обязательно в конце:** `terraform destroy` и проверка в консоли, что ВМ, диски и IP удалены.

### 3. CI для infra (1 ч)

В CI курса есть джоб `terraform`: `fmt -check`, `init -backend=false`, `validate` и `test`. Провайдер берётся из релиза на GitHub, ключи облака не нужны. Добавьте такой же в свой репозиторий.

!!! warning "Частые ошибки"
    - **Оставить лабу на ночь.** Две ВМ с адресами — около 1,4 ₽/ч, за месяц ≈ 1 000 ₽. `terraform destroy` сразу после проверки.
    - **`admin_cidr` не ваш адрес.** Узнайте внешний IP (`curl -s https://ifconfig.me`) и добавьте `/32`. Сменился IP — обновите и `apply`.
    - **Ресурсы в разных зонах.** Подсеть, диск, IP и группа безопасности должны быть в той же зоне, что и ВМ.
    - **`apply` без `-out`.** Между plan и apply кто-то мог изменить код или облако — применится не то, что вы читали.

## Квиз

<div class="dp-quiz" data-quiz="m8-07"></div>

## На собеседовании

??? question "Как проводить тестирование Terraform?"
    **Хороший ответ.** Слоями. Статика: `terraform fmt -check`, `validate`, линтеры (tflint) и сканеры политик (Checkov, Trivy config). Модульные тесты: `terraform test` с `command = plan` и `mock_provider` — быстро и без облака, проверяют логику переменных и связи. Интеграционные: `terraform test` с `apply` в отдельном проекте или Terratest, с обязательным destroy. Плюс ревью плана в MR и проверка, что повторный plan после apply пустой.

<div class="dp-done" data-id="m8-lab" data-xp="50" data-label="Лаба: сеть и бастион в Cloud.ru через Terraform"></div>
<div class="dp-done" data-id="m8-07"></div>

**Источники:** [Terraform tests](https://developer.hashicorp.com/terraform/language/tests), [Mocks](https://developer.hashicorp.com/terraform/language/tests/mocking), [Cloud.ru: провайдер Terraform](https://cloud.ru/docs/terraform-evolution/ug/index), [cloudru_evolution_compute_vm](https://cloud.ru/docs/terraform-evolution/ug/topics/reference/resources/cloudru_evolution_compute_vm), [Репозиторий провайдера cloud-ru/evo-terraform](https://github.com/cloud-ru/evo-terraform), [cloud-init](https://cloudinit.readthedocs.io/en/latest/).
