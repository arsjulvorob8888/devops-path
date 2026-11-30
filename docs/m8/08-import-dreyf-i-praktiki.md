# 8. Импорт, дрейф, workspaces, секреты и OpenTofu

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: import, причины дрейфа, taint, workspaces, секреты, OpenTofu, terragrunt</span>

## Термин

- **Импорт** — взять под управление ресурс, созданный руками. Блок `import { to = адрес  id = "ID в облаке" }` в коде (с Terraform 1.5) или команда `terraform import`. `terraform plan -generate-config-out=generated.tf` черновиком напишет конфигурацию.
- **Дрейф** (drift) — облако отличается от state и кода. Причины: ручные правки в консоли, другой инструмент или скрипт, автоматика облака (автомасштабирование, обновление версии), побочные эффекты одного ресурса на другой, изменения значений по умолчанию в новой версии провайдера. Увидеть — `terraform plan -refresh-only`.
- **`moved`** — переименовать адрес ресурса в state без пересоздания: `count` → `for_each`, перенос в модуль. Замена `terraform state mv` в коде и на ревью.
- **`-replace=адрес`** — пересоздать конкретный ресурс при apply. Заменил устаревший `terraform taint`.
- **Workspaces** — несколько state для одного кода (`terraform workspace new stage`, `terraform.workspace` в коде). Подходят для однотипных копий; для dev/prod с разными правами чаще делают разные каталоги или backend-ключи.
- **Секреты**: не в коде и не в tfvars в Git; `sensitive`, переменные окружения, менеджер секретов; с Terraform 1.10 — **ephemeral**-значения, которые не попадают в state.
- **OpenTofu** — форк Terraform 1.5 после смены лицензии HashiCorp на BSL в 2023 году, открытая лицензия MPL, под Linux Foundation. Совместим по языку и state, добавляет своё (шифрование state).
- **Terragrunt** — обёртка над Terraform/OpenTofu: общий backend и переменные для многих каталогов, зависимости между ними, DRY для десятков окружений.

!!! example "Аналогия"
    Импорт — внести в опись склада коробку, которую кто-то поставил без накладной. Дрейф — кто-то переставил коробки, а в описи по-старому. `moved` — переклеить ярлык на полке, не перекладывая коробку.

## Зачем

Почти в каждой компании есть ресурсы, созданные руками до Terraform, и люди, которые «быстро поправили в консоли». Про import, дрейф, taint, workspaces и OpenTofu спрашивают на собеседованиях junior DevOps постоянно — это 7 вопросов из 30 в нашем банке.

## Схема: дрейф и его исправление

```mermaid
flowchart LR
  K["код"] --> P["plan"]
  S[("state")] --> P
  C["облако<br/>правка руками"] -->|"refresh"| P
  P -->|"код главнее"| A["apply: вернуть как в коде"]
  P -->|"правка нужна"| U["перенести правку в код → plan: No changes"]
```

## Практика (4 ч)

В проекте `~/tf-hello` из урока 3 (провайдер `local`):

1. **Дрейф.** После `apply` вручную допишите строку в `out/hello.txt`. `terraform plan -refresh-only` напишет `Objects have changed outside of Terraform`: провайдер `local` считает изменённый файл удалённым (`has been deleted`), а обычный `plan` предложит создать его заново.
2. **Импорт.** Запомните ID: `terraform state show terraform_data.vm | grep id`. Удалите ресурс из state, не трогая его: `terraform state rm terraform_data.vm`. Теперь `plan` хочет создать его заново. Добавьте в код блок и снова выполните `plan`:

```hcl
import {
  to = terraform_data.vm
  id = "<id из state show>"
}
```

План покажет `terraform_data.vm will be imported` вместо создания — мы проверили. После `apply` блок `import` можно удалить. У ресурсов Cloud.ru то же самое по ID из консоли: `import { to = cloudru_evolution_vpc_vpc.lab  id = "<id VPC>" }`. Импорт есть не у каждого ресурса — смотрите раздел **Import** в документации.

3. **`-replace`.** `terraform apply -replace=terraform_data.vm` пересоздаст ровно один ресурс.
4. **Workspaces.** `terraform workspace new stage && terraform apply`: в `out/hello.txt` будет `stage`, а state лежит в `terraform.tfstate.d/stage/`. Вернитесь: `terraform workspace select default`.
5. **OpenTofu.** Поставьте `tofu` и выполните в том же каталоге `tofu init && tofu plan` — тот же код работает.

!!! warning "Частые ошибки"
    - **Импорт без кода.** После импорта `plan` должен быть пустым — значит, конфигурация совпадает с облаком. Иначе следующий apply «починит» ресурс по коду.
    - **`state mv` руками в проде** без записи. Используйте `moved` — изменение пройдёт ревью и повторится у коллег.
    - **Workspaces для prod и dev с одними ключами.** Ошибка в имени workspace — и apply ушёл в прод. Разделяйте каталоги, backend и права.
    - **Дрейф «потом разберёмся».** Запускайте `plan -refresh-only` по расписанию в CI и алертите на изменения.

## Квиз

<div class="dp-quiz" data-quiz="m8-08"></div>

## На собеседовании

??? question "Что происходит при terraform import? Как добавить имеющиеся ресурсы в tfstate?"
    **Хороший ответ.** Terraform читает объект в облаке по ID и записывает его в state под указанным адресом. Код при этом не создаётся: его пишут руками или черновиком через `plan -generate-config-out`. Современный способ — блок `import { to, id }` в коде: виден в плане и проходит ревью. Критерий успеха — `terraform plan` после импорта показывает «No changes».

??? question "Какие причины расхождений между Terraform и инфраструктурой, кроме ручных правок?"
    **Хороший ответ.** Другие инструменты и скрипты (Ansible, CLI в CI), автоматика облака (автомасштабирование, автообновление версий, ротация сертификатов), зависимые ресурсы, которые меняют друг друга, значения по умолчанию, вычисленные облаком, обновление версии провайдера с другим поведением, `ignore_changes`, частично упавший apply, параллельные apply без блокировки, ресурсы, которые облако удалило само (истёк срок, квота).

??? question "Зачем нужен terraform taint?"
    **Хороший ответ.** Чтобы пометить ресурс на пересоздание при следующем apply — например, ВМ с испорченной настройкой. Команда устарела: вместо неё `terraform apply -replace=адрес`, где пересоздание видно в плане сразу и не меняет state заранее.

??? question "Что такое workspaces в Terraform?"
    **Хороший ответ.** Несколько независимых state для одного каталога кода. Текущий — в `terraform.workspace`, переключение `terraform workspace select`. Удобно для временных копий окружения (ветка, стенд под тест). Для постоянных dev/stage/prod часто выбирают отдельные каталоги или конфигурации backend, чтобы разделить права и снизить риск применить не туда.

??? question "Terraform vs OpenTofu? Для чего нужен terragrunt?"
    **Хороший ответ.** В 2023 году HashiCorp сменил лицензию Terraform на BSL. Сообщество сделало форк OpenTofu с лицензией MPL под Linux Foundation. Язык, провайдеры и state совместимы, OpenTofu добавляет, например, шифрование state. Выбор — по лицензионной политике компании и нужным функциям. Terragrunt — обёртка, которая убирает повторение backend и переменных в многокаталожных проектах и задаёт зависимости между стеками.

<div class="dp-done" data-id="m8-08"></div>

**Источники:** [Import](https://developer.hashicorp.com/terraform/language/import), [moved](https://developer.hashicorp.com/terraform/language/moved), [Workspaces](https://developer.hashicorp.com/terraform/language/state/workspaces), [plan -refresh-only и -replace](https://developer.hashicorp.com/terraform/cli/commands/plan), [Ephemeral-значения](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/ephemeral), [OpenTofu](https://opentofu.org/docs/intro/install/), [Terragrunt](https://terragrunt.gruntwork.io/docs/).
