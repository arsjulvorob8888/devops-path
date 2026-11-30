# 3. Переменные, шаблоны и handlers

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: как завести пользователей не на всех серверах, как отлаживать</span>

## Термин

- **Переменные** задают в инвентаре, в `group_vars/<группа>.yml` и `host_vars/<хост>.yml`, в плее (`vars:`), в ролях и в командной строке `-e`. Если имя задано в нескольких местах, побеждает источник с большим **приоритетом**: `-e` сильнее всех, `group_vars` сильнее `defaults` роли.
- **Магические переменные** Ansible: `inventory_hostname` (имя хоста из инвентаря), `group_names` (его группы), `hostvars` (переменные других хостов).
- **Jinja2** — язык шаблонов: `{{ переменная }}`, фильтры `{{ list | join(', ') }}`, условия `{% if %}`. Модуль `template` превращает файл `.j2` в конфиг на сервере.
- **Handler** — задача, которая выполняется только по уведомлению `notify` и только если уведомившая задача что-то изменила. Запускается один раз в конце плея, даже если уведомлений было несколько.
- **`loop`** — повторить задачу для каждого элемента; **`when`** — условие выполнения.

!!! example "Аналогия"
    Шаблон — бланк договора с полями «ФИО» и «дата», переменные — данные клиента. Handler — сантехник, которого вызывают, только если в квартире меняли трубы, и один раз, даже если меняли три трубы.

## Зачем

Один плейбук обслуживает разные окружения и серверы: порт, домен, список пользователей — в переменных, а не в копиях файлов. Handlers избавляют от лишних перезапусков служб: nginx перезагрузится, только когда его конфиг действительно поменялся.

## Схема

```mermaid
flowchart LR
  GV["group_vars/web.yml<br/>nginx_port: 80"] --> T["template site.conf.j2"]
  HV["-e nginx_port=8080<br/>(сильнее всех)"] -.-> T
  T -- "changed" --> N["notify: Перезагрузить nginx"]
  T -- "ok, файл тот же" --> S["handler не запускается"]
  N --> H["handler в конце плея: service reloaded"]
```

## Практика (4 ч)

1. **Подготовьте каталог** `~/ansible-lab/l3`: скопируйте `ansible.cfg` и `inventory.ini` из урока 1 и добавьте в инвентарь группу `db` с хостом web2 — так один хост окажется в двух группах:

```ini
[db]
web2
```

2. **Переменные групп:**

```yaml
# group_vars/all.yml
team_users:
  - { name: anna, groups: [web, db] }
  - { name: boris, groups: [db] }
```

```yaml
# group_vars/web.yml
nginx_port: 80
site_title: "devops-path"
```

3. **Шаблон** `templates/site.conf.j2`:

```jinja
# {{ ansible_managed }}
server {
    listen {{ nginx_port }} default_server;
    server_name {{ inventory_hostname }};
    root /var/www/html;
    add_header X-Served-By {{ inventory_hostname }} always;
{% if nginx_port != 80 %}
    # нестандартный порт: не забудьте firewall
{% endif %}
}
```

4. **Плейбук** `play.yml` — шаблон с handler, пользователи по группам, факты:

```yaml
---
- name: Переменные, шаблоны и handlers
  hosts: web
  become: true
  tasks:
    - name: Конфиг сайта из шаблона
      ansible.builtin.template:
        src: site.conf.j2
        dest: /etc/nginx/sites-enabled/default
        mode: "0644"
      notify: Перезагрузить nginx

    - name: Пользователи команды — только если группа хоста в их списке
      ansible.builtin.user:
        name: "{{ item.name }}"
        shell: /bin/bash
      loop: "{{ team_users }}"
      loop_control:
        label: "{{ item.name }}"
      when: item.groups | intersect(group_names) | length > 0

    - name: Факты в сообщении
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }}: {{ ansible_facts['distribution'] }} {{ ansible_facts['distribution_version'] }}, группы {{ group_names }}"

  handlers:
    - name: Перезагрузить nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded
```

5. **Запустите и разберите отчёт.** Первый прогон: конфиг `changed`, anna создана на обоих хостах, boris — только на web2 (`skipping: [web1] => (item=boris)`), в конце `RUNNING HANDLER [Перезагрузить nginx]`. Второй прогон: `changed=0`, handler не запускался. Проверка: `curl -sI localhost:18081 | grep -i served` → `X-Served-By: web1`.
6. **Приоритет переменных:** `ansible-playbook play.yml -e nginx_port=8080 --check --diff --limit web1`. В diff будет `- listen 80` / `+ listen 8080` и строка из блока `{% if %}`. Мы проверили этот вывод на стенде.
7. **Отладка:**

```bash
ansible-playbook play.yml -v            # результаты задач; -vvv — SSH и пути модулей
ansible-playbook play.yml --step        # спрашивать перед каждой задачей
ansible-playbook play.yml --start-at-task "Факты в сообщении"
ansible web2 -m ansible.builtin.debug -a "var=group_names"
```

Внутри плейбука — задача `ansible.builtin.debug` с `var:` или `msg:`, а для разбора падения — `register` и `debug: var=result`.

!!! warning "Частые ошибки"
    - **Фигурные скобки в начале значения без кавычек.** `msg: {{ x }}` — YAML прочитает это как словарь. Нужно `msg: "{{ x }}"`.
    - **Handler «не сработал».** Задача вернула `ok` — изменений не было, значит и уведомления нет. Ещё причина: плей упал раньше конца, а handlers выполняются в конце. Поможет `--force-handlers` или `ansible.builtin.meta: flush_handlers`.
    - **Одна и та же переменная в пяти местах.** Потом никто не знает, откуда взялось значение. Значения по умолчанию — в `defaults` роли, отличия окружений — в `group_vars`, `-e` — только для разовых запусков.
    - **`when` с фигурными скобками.** `when: "{{ x }} == 1"` — ошибка стиля и предупреждение. Условие уже Jinja2: `when: x == 1`.

## Квиз

<div class="dp-quiz" data-quiz="m9-03"></div>

## На собеседовании

??? question "Есть группы пользователей, которые должны заводиться не на всех серверах. Как это ограничить?"
    **Хороший ответ.** Описать пользователей данными: у каждого — список групп инвентаря, куда ему нужен доступ, и создавать их циклом с условием `when: item.groups | intersect(group_names) | length > 0`. Другой вариант — держать списки в `group_vars/<группа>.yml`, тогда каждый сервер получит только пользователей своих групп. Удаление — тем же списком со `state: absent`, иначе ушедший сотрудник останется на серверах.

??? question "Как сделать отладку Ansible-кода?"
    **Хороший ответ.** Сначала `--syntax-check` и `ansible-lint`. Затем `--check --diff` на одном хосте через `--limit`. Подробности — `-v`…`-vvvv` (с `-vvvv` видно SSH-подключение). Значения переменных — модуль `debug` и `register`. Пошагово — `--step` и `--start-at-task`. Есть встроенный отладчик: `debugger: on_failed` у задачи или плея открывает консоль при ошибке, где можно посмотреть переменные и повторить задачу.

<div class="dp-done" data-id="m9-03"></div>

**Источники:** [Переменные и приоритет](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_variables.html), [Шаблоны Jinja2](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_templating.html), [Handlers](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_handlers.html), [Циклы](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_loops.html), [Условия](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_conditionals.html), [Отладчик](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_debugger.html).
