# infra/ — лабораторная сеть и зеркало сайта в Cloud.ru Evolution

Код модуля M8 курса devops-path: VPC, подсеть, группы безопасности, бастион и ВМ-зеркало сайта (Docker-образ из M7). State — в Cloud.ru Object Storage.

| Файл | Что внутри |
|---|---|
| `versions.tf` | версия Terraform, провайдер `cloudru/cloud` 2.1.7, backend `s3` (Object Storage, блокировка `use_lockfile`) |
| `variables.tf` | входные переменные с проверками (`admin_cidr` только `/32`) |
| `main.tf` | VPC, подсеть, группы безопасности и правила, модуль `vm` через `for_each` |
| `modules/vm/` | интерфейс, публичный IP, загрузочный диск, ВМ, cloud-init |
| `tests/plan.tftest.hcl` | `terraform test` с моком провайдера: план без облака и ключей |
| `terraformrc.example` | зеркала провайдеров Cloud.ru и Yandex Cloud |

## Проверка без облака (бесплатно)

```bash
cp terraformrc.example ~/.terraformrc
terraform fmt -check -recursive
terraform init -backend=false
terraform validate
terraform test          # 2 passed
```

## Запуск в облаке (платно: ≈ 1,4 ₽/ч за две ВМ и два IP)

```bash
export AUTH_KEY_ID=... AUTH_SECRET=...                                  # ключ сервисного аккаунта
export AWS_ACCESS_KEY_ID="<tenant_id>:<key_id>" AWS_SECRET_ACCESS_KEY=... # ключ Object Storage
cp terraform.tfvars.example terraform.tfvars                            # заполнить
terraform init && terraform plan -out=tfplan && terraform apply tfplan
terraform plan          # No changes — критерий готовности
terraform destroy       # в конце лабораторной обязательно
```

Ключи вводятся только через переменные окружения и никогда не коммитятся: `*.tfvars` и `*.tfstate` в `.gitignore`.
