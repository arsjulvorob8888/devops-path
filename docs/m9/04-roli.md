# 4. Роли, коллекции и идемпотентность

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 7 вопросов: роль, коллекция, vars и defaults, files и templates, идемпотентность</span>

## Термин

- **Роль** — папка стандартной структуры, в которой лежит всё для одной задачи: «настроить nginx», «поставить PostgreSQL». Подключается в плейбуке строкой `roles: [web]`.
- **Структура роли:** `tasks/main.yml` (задачи), `handlers/`, `templates/` (файлы `.j2` с переменными), `files/` (файлы как есть), `defaults/main.yml` (значения по умолчанию, самый слабый приоритет), `vars/main.yml` (внутренние константы, приоритет сильнее `group_vars`), `meta/main.yml` (автор, платформы, зависимости).
- **Коллекция** — пакет, в котором могут быть модули, плагины и роли, с именем `namespace.collection`: `community.general`, `ansible.posix`. Ставится через `ansible-galaxy collection install`.
- **FQCN** (fully qualified collection name) — полное имя модуля: `ansible.builtin.copy`, `community.general.ufw`. ansible-lint требует писать именно так.
- **Идемпотентность** — повторный запуск не меняет систему, если она уже в нужном состоянии. Проверка простая: второй прогон должен дать `changed=0`.

!!! example "Аналогия"
    Задачи плейбука — рецепт, записанный на салфетке. Роль — карточка рецепта из книги: ингредиенты по умолчанию (`defaults`), что можно заменить по вкусу (переменные), а что трогать нельзя (`vars`). Коллекция — сама кулинарная книга с десятками карточек и инструментами.

## Зачем

Роли переиспользуют: одна роль `web` для всех сайтов, отличия — в переменных. Ревьюер видит интерфейс роли в `defaults/main.yml`. На собеседованиях по Ansible про роли спрашивают больше всего: в нашем банке это 7 из 23 вопросов.

## Схема

```mermaid
flowchart TB
  S["site.yml<br/>hosts: web<br/>roles: [web]"] --> R["roles/web"]
  R --> D["defaults/main.yml<br/>web_port: 80"]
  R --> T["tasks/main.yml"]
  R --> TM["templates/site.conf.j2"]
  R --> H["handlers/main.yml"]
  R --> M["meta/main.yml"]
  GV["group_vars/web.yml<br/>web_port: 8080"] -- "сильнее defaults" --> D
  C["requirements.yml<br/>community.general"] -. "модуль ufw" .-> T
```

## Практика (5 ч)

1. **Каркас роли** в `~/ansible-lab`:

```bash
mkdir -p roles && ansible-galaxy role init roles/web    # Role roles/web was created successfully
ls roles/web     # README.md defaults files handlers meta tasks templates tests vars
```

Каркас сразу не проходит `ansible-lint`: в заготовках `meta/main.yml` и `tests/test.yml` линтер находит `schema[meta]`, `name[play]`, `yaml[comments]` — мы проверили на ansible-lint 26.11. Удалите лишнее и заполните `meta/main.yml`:

```bash
rm -rf roles/web/tests roles/web/vars roles/web/files
cat > roles/web/meta/main.yml <<'YML'
---
galaxy_info:
  author: ваш-логин
  description: Nginx и сайт devops-path
  license: MIT
  min_ansible_version: "2.17"
  platforms:
    - name: Ubuntu
      versions: [noble]
dependencies: []
YML
```

2. **Значения по умолчанию** `roles/web/defaults/main.yml` — это интерфейс роли:

```yaml
---
web_port: 80
web_server_name: "_"
web_root: /var/www/devops-path
web_site_version: "0.9.0"
```

3. **Задачи** `roles/web/tasks/main.yml`:

```yaml
---
- name: Пакет nginx
  ansible.builtin.apt:
    name: nginx
    state: present
    update_cache: true
    cache_valid_time: 3600

- name: Каталог сайта
  ansible.builtin.file:
    path: "{{ web_root }}"
    state: directory
    owner: www-data
    group: www-data
    mode: "0755"

- name: Страница-заглушка
  ansible.builtin.template:
    src: index.html.j2
    dest: "{{ web_root }}/index.html"
    owner: www-data
    group: www-data
    mode: "0644"

- name: Конфиг виртуального хоста
  ansible.builtin.template:
    src: site.conf.j2
    dest: /etc/nginx/sites-available/devops-path
    mode: "0644"
  notify: Перезагрузить nginx

- name: Включить сайт
  ansible.builtin.file:
    src: /etc/nginx/sites-available/devops-path
    dest: /etc/nginx/sites-enabled/devops-path
    state: link
  notify: Перезагрузить nginx

- name: Выключить сайт default
  ansible.builtin.file:
    path: /etc/nginx/sites-enabled/default
    state: absent
  notify: Перезагрузить nginx

- name: Nginx запущен
  ansible.builtin.service:
    name: nginx
    state: started
    enabled: true
```

4. **Handlers** `roles/web/handlers/main.yml` — сначала проверка конфига, потом reload. Обе задачи слушают одно имя через `listen`, и при ошибке в конфиге nginx не перезагрузится со сломанным файлом:

```yaml
---
- name: Проверить конфиг nginx
  ansible.builtin.command: nginx -t
  changed_when: false
  listen: Перезагрузить nginx

- name: Reload nginx
  ansible.builtin.service:
    name: nginx
    state: reloaded
  listen: Перезагрузить nginx
```

5. **Шаблоны** `roles/web/templates/`:

```jinja
{# site.conf.j2 #}
# {{ ansible_managed }}
server {
    listen {{ web_port }} default_server;
    server_name {{ web_server_name }};
    root {{ web_root }};
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    location / { try_files $uri $uri/ =404; }
    location = /healthz { return 200 "ok\n"; }
}
```

```jinja
{# index.html.j2 #}
<!doctype html>
<meta charset="utf-8">
<title>devops-path {{ web_site_version }}</title>
<h1>devops-path {{ web_site_version }}</h1>
<p>Хост: {{ inventory_hostname }} ({{ ansible_facts['distribution'] }} {{ ansible_facts['distribution_version'] }})</p>
```

6. **Плейбук** `site.yml` и запуск дважды:

```yaml
---
- name: Веб-серверы devops-path
  hosts: web
  become: true
  roles:
    - web
```

```bash
ansible-playbook site.yml      # changed > 0, в конце RUNNING HANDLER
ansible-playbook site.yml      # web1 … changed=0   web2 … changed=0
curl -s localhost:18081/healthz   # ok
ansible-lint                   # Passed … profile 'production'
```

7. **Коллекции.** Создайте `requirements.yml` и поставьте коллекции так же, как это сделает CI:

```yaml
---
collections:
  - name: community.general
    version: ">=12.0.0"
```

```bash
ansible-galaxy collection install -r requirements.yml
ansible-doc community.general.ufw | head -5
```

Если коллекция не установлена, плейбук падает ещё до запуска: `couldn't resolve module/action 'community.general.ufw'` — мы получили эту ошибку на чистом `ansible-core`.

8. **Сыграйте в игру** ниже — команды Ansible из уроков 1–5.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="ans"></div>

!!! warning "Частые ошибки"
    - **Настройки роли в `vars/` вместо `defaults/`.** Значение из `vars/main.yml` сильнее `group_vars`, и пользователь роли не сможет его переопределить. Мы разберём это на квесте в уроке 7.
    - **Второй прогон снова `changed`.** Виноваты обычно `shell`/`command` без `changed_when` или `creates`, шаблон с меняющимся содержимым (дата в файле), `apt` с `state: latest`. Ищите задачу с `changed` во втором прогоне.
    - **Короткие имена модулей.** `copy:` работает, но ansible-lint ругается `fqcn[action-core]`, а при конфликте имён модуль может взяться из другой коллекции.
    - **Роль без `meta/main.yml` в Galaxy.** Для публикации нужны `galaxy_info`: автор, лицензия, платформы.

## Квиз

<div class="dp-quiz" data-quiz="m9-04"></div>

## На собеседовании

??? question "Что такое роль в Ansible и что в ней лежит?"
    **Хороший ответ.** Роль — переиспользуемый набор задач, обработчиков, шаблонов, файлов и переменных со стандартной структурой каталогов: `tasks`, `handlers`, `templates`, `files`, `defaults`, `vars`, `meta`, при желании `tests`. Ansible сам находит файлы по этой структуре: `template: src=site.conf.j2` ищется в `templates/` роли. Роль подключают через `roles:` в плее или задачами `include_role` / `import_role`.

??? question "В роли есть каталоги vars и defaults. Чем они отличаются?"
    **Хороший ответ.** `defaults` — значения по умолчанию с самым низким приоритетом, их предполагается переопределять из `group_vars`, `host_vars` или `-e`; это интерфейс роли. `vars` — внутренние значения роли с высоким приоритетом, их не перекроет `group_vars`, только `-e` и некоторые источники выше. Поэтому настраиваемое — в `defaults`, константы вроде имён пакетов под разные ОС — в `vars`.

??? question "Чем отличаются каталоги files и templates?"
    **Хороший ответ.** `files` — файлы, которые копируются как есть модулем `copy` (бинарники, статические конфиги, сертификаты CA). `templates` — шаблоны Jinja2 `.j2`, которые модуль `template` перед копированием заполняет переменными и фактами конкретного хоста.

??? question "Чем роль отличается от коллекции? Когда что использовать?"
    **Хороший ответ.** Роль — одна единица автоматизации: настроить nginx. Коллекция — формат распространения: внутри модули, плагины, роли и плейбуки с общим неймспейсом и версией, как `community.general`. Плейбук — то, что запускают: связывает хосты с ролями. Для своего проекта хватает ролей в репозитории; коллекцию делают, когда нужны свои модули или роли переиспользуют много команд.

??? question "Что такое идемпотентность и как сделать скрипт идемпотентным?"
    **Хороший ответ.** Операция идемпотентна, если повторное выполнение даёт тот же результат и ничего не ломает. В Ansible это свойство модулей: они описывают желаемое состояние (`state: present`) и меняют только отличающееся. Проверка — второй прогон с `changed=0`, в CI это отдельный шаг. В Bash идемпотентность делают проверками перед действием: `mkdir -p`, `grep -q … || echo … >>`, `id user || useradd user`, `ln -sfn`.

<div class="dp-done" data-id="m9-04"></div>

**Источники:** [Роли](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_reuse_roles.html), [Коллекции: установка](https://docs.ansible.com/projects/ansible/latest/collections_guide/collections_installing.html), [ansible-galaxy role init](https://docs.ansible.com/projects/ansible/latest/cli/ansible-galaxy.html), [community.general.ufw](https://docs.ansible.com/projects/ansible/latest/collections/community/general/ufw_module.html), [ansible-lint: правила](https://docs.ansible.com/projects/lint/rules/), [Приоритет переменных](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_variables.html#understanding-variable-precedence).
