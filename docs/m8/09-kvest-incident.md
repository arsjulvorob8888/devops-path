# 9. Квест-инцидент «Добавили одну ВМ — plan хочет пересоздать всё»

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, облако не нужно</span>

!!! danger "Понедельник, 10:15. Сообщение от коллеги"
    «Добавил в список ВМ мониторинг, запустил plan — а он хочет удалить и пересоздать бастион и зеркало! В проде так нельзя: имена ВМ в облаке неизменяемы, будет простой. И безопасники ругаются, что в репозитории могут оказаться state и файл с ключом облака.» Задачи: план показывает только одну новую ВМ, ресурсы адресуются по имени, state и tfvars не попадут в Git.

## Подготовка (3 мин)

Нужен Terraform из [урока 3](03-terraform-osnovy.md). Ресурс `terraform_data` встроен в Terraform, провайдеры и облако не нужны.

```bash
# Квест M8: «Добавили одну ВМ — plan хочет пересоздать всё». Нужен Terraform ≥ 1.5 (урок 3), облако не нужно.
rm -rf ~/quest-m8 && mkdir -p ~/quest-m8 && cd ~/quest-m8 && git init -q
cat > main.tf <<'TF'
# Учебная модель: terraform_data вместо ВМ. Имя ВМ в облаке неизменяемо,
# поэтому смена имени = пересоздание (как поле name у ресурсов Cloud.ru).
variable "vms" {
  type    = list(string)
  default = ["bastion", "mirror"]
}

resource "terraform_data" "vm" {
  count            = length(var.vms)
  triggers_replace = "dp-lab-${var.vms[count.index]}"
  input            = { name = "dp-lab-${var.vms[count.index]}", disk = "10GB" }
}

output "names" {
  value = terraform_data.vm[*].output.name
}
TF
cat > terraform.tfvars <<'TV'
cloud_secret = "AUTH-SECRET-DO-NOT-COMMIT"
TV
printf '.terraform/\n' > .gitignore
terraform init -input=false >/dev/null && terraform apply -auto-approve -input=false >/dev/null 2>&1
# Коллега «просто добавил мониторинг» в начало списка:
sed -i 's/default = \["bastion", "mirror"\]/default = ["monitor", "bastion", "mirror"]/' main.tf
cat > .quest-check <<'SH'
#!/usr/bin/env bash
cd ~/quest-m8 || exit 1; fail=0; ok() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
out=$(terraform plan -input=false -no-color 2>&1)
sum=$(grep -E '^Plan:|No changes' <<<"$out" | head -1)
[[ $sum == "Plan: 1 to add, 0 to change, 0 to destroy." ]] && ok "план: только одна новая ВМ" || bad "план: ${sum:-ошибка: $(grep -m1 Error <<<"$out")}"
grep -q 'terraform_data.vm\["monitor"\]' <<<"$out" && ok "ВМ адресуются по имени (for_each)" || bad "в плане нет terraform_data.vm[\"monitor\"] — ресурсы всё ещё по индексу"
grep -qE '^\s*count\s*=' main.tf && bad "в main.tf остался count" || ok "count заменён"
for p in '*.tfstate' '*.tfvars'; do
  git check-ignore -q "x${p#\*}" && ok ".gitignore закрывает $p" || bad ".gitignore не закрывает $p"
done
((fail)) && echo "Ещё не всё 🙂" || echo "🎉 Инфраструктура в безопасности. Квест пройден!"
exit $fail
SH
chmod +x .quest-check
echo "Готово: cd ~/quest-m8 && terraform plan   Проверка: ~/quest-m8/.quest-check"
```

```bash
cd ~/quest-m8
terraform plan        # Plan: 3 to add, 0 to change, 2 to destroy.
~/quest-m8/.quest-check
```

## Подсказки

??? tip "Подсказка 1: почему пересоздание"
    Посмотрите на адреса в плане: `terraform_data.vm[0]`, `[1]`. Что стало с индексом бастиона после вставки `monitor` в начало списка? Урок 5.

??? tip "Подсказка 2: как перейти на имена без пересоздания"
    `for_each = var.vms` с типом `set(string)` и `each.key`. Существующие объекты в state всё ещё лежат по старым адресам `[0]` и `[1]` — как сказать Terraform, что это теперь `["bastion"]` и `["mirror"]`? Урок 8.

??? tip "Подсказка 3: безопасность"
    `cat .gitignore`. Что из `ls` не должно попасть в коммит? `git check-ignore -v terraform.tfstate`.

??? success "Разбор (откройте после попытки)"
    ```hcl
    variable "vms" {
      type    = set(string)
      default = ["monitor", "bastion", "mirror"]
    }

    resource "terraform_data" "vm" {
      for_each         = var.vms
      triggers_replace = "dp-lab-${each.key}"
      input            = { name = "dp-lab-${each.key}", disk = "10GB" }
    }

    moved {
      from = terraform_data.vm[0]
      to   = terraform_data.vm["bastion"]
    }

    moved {
      from = terraform_data.vm[1]
      to   = terraform_data.vm["mirror"]
    }

    output "names" {
      value = [for vm in terraform_data.vm : vm.output.name]
    }
    ```

    ```bash
    printf '.terraform/\n*.tfstate\n*.tfstate.*\n*.tfvars\n' > .gitignore
    terraform plan                 # Plan: 1 to add, 0 to change, 0 to destroy.
    ~/quest-m8/.quest-check        # 🎉 Инфраструктура в безопасности
    terraform apply -auto-approve && terraform plan   # No changes.
    ```

    Почему так: `count` адресует ресурсы по позиции. Вставка в начало сдвинула индексы: `[0]` стал `monitor`, а поле с именем у нас неизменяемое (`triggers_replace`), поэтому Terraform решил пересоздать оба старых объекта и создать третий. `for_each` адресует по ключу, а блоки `moved` переносят существующие объекты в state на новые адреса без пересоздания. `terraform.tfvars` с секретом и `terraform.tfstate` нельзя коммитить: в state бывают пароли в открытом виде. Профилактика: `for_each` для именованных ресурсов с самого начала, ревью плана в MR (строки `-/+` — красный флаг), `.gitignore` и gitleaks в CI.

<div class="dp-done" data-id="m8-quest" data-xp="100" data-label="Квест «plan хочет пересоздать всё» пройден"></div>

## 🏁 Веха проекта M8

!!! success "Что сделать в своём репозитории DevOps-MyPath"
    1. Каталог `infra/` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/tree/main/infra): VPC, подсеть, группы безопасности, модуль `vm`, бастион и ВМ-зеркало с образом сайта из M7.
    2. Remote state в Object Storage Cloud.ru с версионированием и `use_lockfile` (урок 4).
    3. `terraform test` с моком провайдера и джоб `terraform` в CI: fmt, validate, test.
    4. Один прогон в облаке: `apply` → `terraform plan` показывает `No changes` → скриншот зеркала → `destroy`. Стоимость прогона ≈ 5 ₽.
    5. README `infra/` и запись в CHANGELOG, тег `v0.8.0`.

<div class="dp-done" data-id="m8-milestone" data-xp="100" data-label="Веха M8: infra/ в Terraform и зеркало в Cloud.ru"></div>

## Постмортем (15 мин)

`notes/postmortem-m8.md`: почему `count` по списку опасен, как бы это поймало ревью плана, какое правило добавить в чек-лист MR.

## Уборка

```bash
cd ~/quest-m8 && terraform destroy -auto-approve && cd ~ && rm -rf ~/quest-m8 ~/tf-hello ~/tf-vars ~/tf-state
docker rm -f s3lab 2>/dev/null
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m8-09"></div>

## На собеседовании

??? question "Как конвертировать Kubernetes YAML-манифест в HCL средствами Linux и Terraform?"
    **Хороший ответ.** В провайдере `hashicorp/kubernetes` есть ресурс `kubernetes_manifest`, который принимает манифест как объект: `manifest = yamldecode(file("deploy.yaml"))` — конвертировать вручную не нужно. Чтобы получить именно HCL-текст, можно `terraform console` с `yamldecode(file(...))` и вывести результат, или утилиты вроде `tfk8s`. Для многодокументного YAML — разбить по `---` или использовать `kubernetes_manifest` с `for_each`.

??? question "Как удалить ресурс из управления Terraform, не удаляя его в облаке?"
    **Хороший ответ.** Блок `removed { from = адрес  lifecycle { destroy = false } }` (Terraform 1.7+) — изменение пройдёт ревью. Или команда `terraform state rm адрес`. После этого plan не трогает объект, а сам объект остаётся в облаке.

<div class="dp-done" data-id="m8-09"></div>

**Источники:** [moved](https://developer.hashicorp.com/terraform/language/moved), [for_each](https://developer.hashicorp.com/terraform/language/meta-arguments/for_each), [removed](https://developer.hashicorp.com/terraform/language/block/removed), [kubernetes_manifest](https://registry.terraform.io/providers/hashicorp/kubernetes/latest/docs/resources/manifest), [Чувствительные данные в state](https://developer.hashicorp.com/terraform/language/state/sensitive-data).
