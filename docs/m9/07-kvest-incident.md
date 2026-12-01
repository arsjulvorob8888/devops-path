# 7. Квест-инцидент «На сайте старая версия, а nginx дёргается при каждом деплое»

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, серверы не нужны</span>

!!! danger "Четверг, 18:40. Сообщение от тимлида"
    «Выкатили 0.9.1, а на сайте 0.9.0. В group_vars версия правильная, я проверил. Ещё мониторинг показывает перезагрузку сайта при каждом прогоне плейбука, даже если ничего не меняли. И почему токен API лежит в репозитории открытым текстом?» Задачи: на сайте версия из `group_vars`, повторный прогон — `changed=0`, токен зашифрован Vault и всё ещё попадает в конфиг.

## Подготовка (3 мин)

Нужен Ansible из [урока 1](01-osnovy-i-inventory.md). Квест работает на локальной машине через `ansible_connection=local`: SSH и контейнеры не нужны. Пароль Vault в квесте учебный и лежит в `.vault_pass` — в настоящем проекте так нельзя (урок 5).

```bash
# Квест M9: создаёт ~/quest-m9 с «сломанным» проектом Ansible
set -e
Q=~/quest-m9; rm -rf "$Q"; mkdir -p "$Q"/{group_vars/web,roles/site/{tasks,handlers,templates,vars,defaults}}
cd "$Q"
printf 'demo-quest-pass\n' > .vault_pass; chmod 600 .vault_pass   # учебный пароль, в настоящем репо его нет
cat > ansible.cfg <<'CFG'
[defaults]
inventory = inventory.ini
vault_password_file = .vault_pass
CFG
printf '[web]\nlocalhost ansible_connection=local ansible_python_interpreter=auto_silent\n' > inventory.ini
cat > site.yml <<'YML'
---
- name: Сайт
  hosts: web
  gather_facts: false
  roles:
    - site
YML
cat > group_vars/web/main.yml <<'YML'
---
site_version: "0.9.1"
site_dir: "{{ lookup('env', 'HOME') }}/quest-m9/www"
YML
cat > group_vars/web/secrets.yml <<'YML'
---
api_token: "demo-token-123"
YML
cat > roles/site/vars/main.yml <<'YML'
---
site_version: "0.9.0"
YML
printf -- '---\nsite_title: devops-path\n' > roles/site/defaults/main.yml
cat > roles/site/tasks/main.yml <<'YML'
---
- name: Каталог сайта
  ansible.builtin.file:
    path: "{{ site_dir }}"
    state: directory
    mode: "0755"

- name: Страница с версией
  ansible.builtin.shell: echo "<h1>{{ site_title }} {{ site_version }}</h1>" > {{ site_dir }}/index.html
  notify: Перезагрузить сайт

- name: Конфиг с токеном API
  ansible.builtin.template:
    src: app.env.j2
    dest: "{{ site_dir }}/app.env"
    mode: "0600"
  notify: Перезагрузить сайт
YML
printf 'API_TOKEN={{ api_token }}\nSITE_VERSION={{ site_version }}\n' > roles/site/templates/app.env.j2
cat > roles/site/handlers/main.yml <<'YML'
---
- name: Перезагрузить сайт
  ansible.builtin.shell: date +%T >> {{ site_dir }}/reloads.log
  changed_when: true
YML
cat > .quest-check <<'CHK'
#!/usr/bin/env bash
cd ~/quest-m9 || exit 1
ok=1
ansible-playbook site.yml > /tmp/qm9-1.log 2>&1 || { echo "❌ Плейбук падает: tail /tmp/qm9-1.log"; exit 1; }
ansible-playbook site.yml > /tmp/qm9-2.log 2>&1 || { echo "❌ Второй прогон падает: tail /tmp/qm9-2.log"; exit 1; }
if grep -Eq 'changed=0 ' /tmp/qm9-2.log; then echo "✅ Повторный прогон: changed=0 — роль идемпотентна"
else echo "❌ Повторный прогон что-то меняет и перезагружает сайт: $(grep -Eo 'changed=[0-9]+' /tmp/qm9-2.log)"; ok=0; fi
if grep -q '0.9.1' www/index.html 2>/dev/null && grep -q 'SITE_VERSION=0.9.1' www/app.env 2>/dev/null; then echo "✅ На сайте версия 0.9.1 из group_vars"
else echo "❌ На сайте не та версия: $(cat www/index.html 2>/dev/null)"; ok=0; fi
if head -1 group_vars/web/secrets.yml | grep -q '^\$ANSIBLE_VAULT'; then echo "✅ secrets.yml зашифрован Vault"
else echo "❌ Токен лежит в group_vars/web/secrets.yml открытым текстом"; ok=0; fi
if grep -q 'API_TOKEN=demo-token-123' www/app.env 2>/dev/null; then echo "✅ Токен расшифрован и попал в конфиг"
else echo "❌ В www/app.env нет токена"; ok=0; fi
[ $ok = 1 ] && echo "🎉 Деплой снова предсказуем. Квест пройден!" || echo "Ещё не всё 🙂"
CHK
chmod +x .quest-check
echo "Готово: cd ~/quest-m9 && ansible-playbook site.yml"
```

```bash
cd ~/quest-m9
ansible-playbook site.yml && ansible-playbook site.yml   # второй раз тоже changed=2
cat www/index.html                                      # <h1>devops-path 0.9.0</h1>
~/quest-m9/.quest-check
```

## Подсказки

??? tip "Подсказка 1: откуда 0.9.0"
    `grep -rn site_version .` — переменная задана в двух местах. Какой источник сильнее: `group_vars` или `vars/` роли? Урок 4, вопрос про `vars` и `defaults`.

??? tip "Подсказка 2: почему перезагрузка каждый раз"
    Какая задача во втором прогоне `changed`? Модуль `shell` не знает, что файл уже такой. Каким модулем кладут файл по шаблону? Урок 3.

??? tip "Подсказка 3: токен"
    `head -1 group_vars/web/secrets.yml`. Какая команда шифрует файл? Пароль уже настроен в `ansible.cfg` через `vault_password_file`.

??? success "Разбор (откройте после попытки)"
    ```bash
    rm roles/site/vars/main.yml        # версия из vars/ роли перебивала group_vars
    printf '<h1>{{ site_title }} {{ site_version }}</h1>\n' > roles/site/templates/index.html.j2
    ```

    В `roles/site/tasks/main.yml` задачу с `shell` замените шаблоном:

    ```yaml
    - name: Страница с версией
      ansible.builtin.template:
        src: index.html.j2
        dest: "{{ site_dir }}/index.html"
        mode: "0644"
      notify: Перезагрузить сайт
    ```

    ```bash
    ansible-vault encrypt group_vars/web/secrets.yml
    ~/quest-m9/.quest-check     # 🎉 Деплой снова предсказуем. Квест пройден!
    ansible-lint site.yml roles # Passed … 'production'
    ```

    Почему так: у `vars/main.yml` роли приоритет выше, чем у `group_vars`, поэтому значение из инвентаря молча проигрывало. Настраиваемые значения роли кладут в `defaults/`. Задача `shell` с перенаправлением `>` всегда сообщает `changed` и каждый раз будит handler — модуль `template` сравнивает содержимое и меняет файл, только если оно другое. Токен в открытом виде попадает в историю Git навсегда: после шифрования его всё равно нужно перевыпустить. Профилактика: шаг «второй прогон — changed=0» в CI (урок 6), ansible-lint с профилем `production` (он ругается на `shell` без `changed_when`) и gitleaks в CI (M12).

<div class="dp-done" data-id="m9-quest" data-xp="100" data-label="Квест «старая версия и лишние перезагрузки» пройден"></div>

## 🏁 Веха проекта M9

!!! success "Что сделать в своём репозитории DevOps-MyPath"
    1. Каталог `ansible/` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/tree/main/ansible): роль `web` (nginx, заголовки, `/healthz`, деплой `site.tar.gz`, ufw), инвентари `lab.ini` и `cloudru.ini.example`, `requirements.yml`.
    2. `ansible-lint` с профилем `production` без ошибок.
    3. Джоб `ansible` в CI: два контейнера, два прогона, второй — `changed=0`, `curl /healthz`.
    4. Секреты — только через Vault или секреты CI, пароль Vault не в репозитории.
    5. README `ansible/` и запись в CHANGELOG, тег `v0.9.0`.

<div class="dp-done" data-id="m9-milestone" data-xp="100" data-label="Веха M9: роль nginx + firewall + деплой"></div>

## Постмортем (15 мин)

`notes/postmortem-m9.md`: почему значение из `group_vars` проиграло, как CI поймал бы лишние `changed`, что сделать с токеном, который уже был в истории Git.

## Уборка

```bash
rm -rf ~/quest-m9
docker rm -f web1 web2      # стенд из урока 1, если он больше не нужен
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m9-07"></div>

## На собеседовании

??? question "В чём разница между playbook и role, и между role и group?"
    **Хороший ответ.** Плейбук — то, что запускают: связывает хосты с задачами и ролями. Роль — переиспользуемый блок задач со своими шаблонами и переменными, сама по себе не запускается. Группа — часть инвентаря, набор хостов (`[web]`), к которому привязываются переменные `group_vars/web.yml` и на который нацеливают плей `hosts: web`. Типовая связка: плейбук `site.yml` применяет роль `web` к группе `web`.

??? question "На новом сервере нет Python. Как установить его Ansible-ом?"
    **Хороший ответ.** Модулем `raw`, которому Python не нужен: `ansible new -m raw -a "apt-get update && apt-get install -y python3" -b`, или первой задачей плея с `gather_facts: false`, потому что сбор фактов уже требует Python. После этого работают обычные модули. В облаке проще поставить Python через cloud-init при создании ВМ.

<div class="dp-done" data-id="m9-07"></div>

**Источники:** [Приоритет переменных](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_variables.html#understanding-variable-precedence), [template](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/template_module.html), [Шифрование файлов Vault](https://docs.ansible.com/projects/ansible/latest/vault_guide/vault_encrypting_content.html), [ansible-lint: no-changed-when](https://docs.ansible.com/projects/lint/rules/no-changed-when/), [raw](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/raw_module.html).
