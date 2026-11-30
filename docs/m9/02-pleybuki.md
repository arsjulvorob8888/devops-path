# 2. Плейбуки

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: как запустить без изменений, raw/command/shell, последовательно по хостам</span>

## Термин

- **Плейбук (playbook)** — YAML-файл со списком **плеев (plays)**. Плей говорит: «на этих хостах (`hosts`) выполни эти задачи (`tasks`)».
- **Задача (task)** — один вызов модуля с параметрами и человеческим именем `name`. Задачи идут по порядку, каждая — сразу на всех хостах плея.
- **`become`** — повышение прав (по умолчанию через sudo до root). Ключ командной строки `-b` / `--become`.
- **Режим проверки** `--check` — «что бы изменилось», без изменений; `--diff` показывает разницу в файлах.
- **`register`** — сохранить результат задачи в переменную; **`changed_when`** / **`failed_when`** — самому решить, считать ли задачу изменением или ошибкой.
- **Теги** — метки задач, чтобы запускать часть плейбука: `--tags nginx`.

!!! example "Аналогия"
    Ad-hoc команда — сказать бригаде «покрасьте стену». Плейбук — техкарта ремонта: шаги по порядку, с проверками, одинаковая для каждой квартиры, и её можно отдать другой бригаде.

## Зачем

Плейбук — это документация и автоматизация в одном файле: его читают на ревью, гоняют в CI и запускают повторно без страха. На собеседованиях почти всегда спрашивают, как проверить плейбук без выполнения и как катить изменения по одному серверу.

## Схема

```mermaid
flowchart TB
  P["site.yml"] --> PL1["play: hosts web, become"]
  PL1 --> F["Gathering Facts"]
  F --> T1["task: apt nginx"] --> T2["task: copy index.html"] --> T3["task: service started"]
  T3 --> R["PLAY RECAP: ok / changed / failed по каждому хосту"]
```

## Практика (4 ч)

Работаем в `~/ansible-lab` со стендом из урока 1.

1. **Первый плейбук** `first.yml`:

```yaml
---
- name: Первый плейбук — nginx на группе web
  hosts: web
  become: true
  serial: 1                     # по одному хосту: сначала web1, потом web2
  tasks:
    - name: Пакет nginx установлен
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true
        cache_valid_time: 3600
      tags: [nginx]

    - name: Страница с именем хоста
      ansible.builtin.copy:
        content: "Привет от {{ inventory_hostname }}\n"
        dest: /var/www/html/index.html
        mode: "0644"
      tags: [page]

    - name: Nginx запущен
      ansible.builtin.service:
        name: nginx
        state: started
      tags: [nginx]

    - name: Версия nginx
      ansible.builtin.command: nginx -v
      register: nginx_version
      changed_when: false
      tags: [nginx]

    - name: Показать версию
      ansible.builtin.debug:
        msg: "{{ nginx_version.stderr }}"
      tags: [nginx]
```

2. **Проверьте до запуска** — три быстрых шага, которые стоит делать всегда:

```bash
ansible-playbook first.yml --syntax-check    # playbook: first.yml
ansible-playbook first.yml --list-tasks      # задачи и теги
ansible-lint first.yml                       # Passed … profile 'production'
```

3. **Запустите дважды** и сравните итоги:

```bash
ansible-playbook first.yml   # web1: ok=6 changed=3 … затем web2 — из-за serial: 1
ansible-playbook first.yml   # changed=0: всё уже в нужном состоянии
curl -s localhost:18082      # Привет от web2
```

Мы проверили на стенде: первый прогон даёт `changed=3` на каждом хосте, второй — `changed=0`. Задача с `nginx -v` не считается изменением благодаря `changed_when: false`.

4. **Измените страницу** (текст в `content`) и выполните `ansible-playbook first.yml --check --diff --limit web1`. Ansible покажет строки `-` и `+`, но ничего не поменяет. Уберите `--check` — изменится только web1.
5. **Теги:** `ansible-playbook first.yml --tags page` выполнит только задачу со страницей.
6. **raw, command, shell.** Сравните:

```bash
ansible web1 -m raw -a "cat /etc/os-release | head -1"   # без Python на хосте, просто SSH
ansible web1 -m command -a "ls /etc/nginx"               # без shell: | > $VAR не работают
ansible web1 -m shell -a "ls /etc/nginx | wc -l"         # через /bin/sh, пайпы работают
```

`raw` нужен, когда на сервере ещё нет Python: `ansible new -m raw -a "apt-get install -y python3" -b`, а затем уже обычные модули.

!!! warning "Частые ошибки"
    - **Отступы YAML.** Модуль и его параметры — на разных уровнях: `ansible.builtin.apt:` и ниже на два пробела `name: nginx`. Ошибка `conflicting action statements` — обычно параметр съехал на уровень модуля.
    - **`shell` вместо модуля.** `shell: apt-get install -y nginx` работает, но всегда `changed` и не умеет `--check`. Ищите модуль: `ansible-doc -l | grep apt`.
    - **`--check` «прошёл» — значит всё хорошо.** Задачи `command`/`shell` в режиме проверки пропускаются, а задача, которая зависит от их `register`, может упасть только в настоящем прогоне.
    - **Нет `name` у задач.** В отчёте будет только имя модуля, и по логу CI не понять, что сломалось. ansible-lint это ловит.

## Квиз

<div class="dp-quiz" data-quiz="m9-02"></div>

## На собеседовании

??? question "Какой командой проверить, что будет делать плейбук или роль, без фактического выполнения?"
    **Хороший ответ.** `ansible-playbook site.yml --check --diff` — режим проверки: модули сообщают, что изменили бы, а `--diff` показывает разницу в файлах. Плюс `--syntax-check` для синтаксиса и `--list-tasks` / `--list-hosts`, чтобы увидеть задачи и хосты. Оговорка: `command` и `shell` в check-режиме пропускаются, поэтому результат не стопроцентный — для этого есть тесты ролей в Molecule.

??? question "Чем отличаются модули raw, command и shell?"
    **Хороший ответ.** `raw` отправляет команду по SSH как есть, Python на хосте не нужен — им ставят Python на новый сервер. `command` запускает программу без оболочки: нет пайпов, перенаправлений и переменных окружения, зато безопаснее. `shell` выполняет строку через `/bin/sh` со всеми возможностями оболочки. Все три не идемпотентны сами по себе: нужны `creates`/`removes` или `changed_when`. Где есть модуль, лучше модуль.

??? question "По умолчанию задача выполняется параллельно на всех хостах. Как катить последовательно?"
    **Хороший ответ.** `serial: 1` на уровне плея — весь плей пройдёт хост за хостом. Можно задать долю: `serial: "30%"` или список `[1, 5, "100%"]` для канареечного выката, а `max_fail_percentage` остановит выкат при ошибках. Для одной задачи есть `throttle: 1`. Число параллельных соединений в целом — `forks` в `ansible.cfg` (по умолчанию 5).

<div class="dp-done" data-id="m9-02"></div>

**Источники:** [Плейбуки](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_intro.html), [Check и diff](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_checkmode.html), [Теги](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_tags.html), [Стратегии и serial](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_strategies.html), [Модуль raw](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/raw_module.html), [command](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/command_module.html), [shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html).
