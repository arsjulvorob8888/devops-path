# 6. Лаба: роль web — nginx, firewall и деплой сайта

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">💸 0 ₽ на стенде Docker, ≈ 3 ₽ за прогон на ВМ Cloud.ru</span> <span class="dp-chip">🧪 лаба · +50 XP</span>

## Термин

- **Деплой артефакта** — на сервер едет готовая сборка (`site.tar.gz` после `mkdocs build`), а не исходники. Сервер не собирает, только раздаёт.
- **ufw** — простой интерфейс к firewall Ubuntu. Правило «запрещать всё входящее, кроме 22 и 80» — минимум для веб-сервера.
- **`unarchive`** — модуль, который копирует архив с машины управления и распаковывает его на сервере. Повторная распаковка того же архива даёт `ok`.
- **Тест идемпотентности в CI** — два прогона роли подряд на чистых контейнерах: первый настраивает, второй обязан дать `changed=0`.

!!! example "Аналогия"
    Роль из урока 4 — квартира с мебелью. Сейчас мы заселяем жильцов (сайт), ставим замок на дверь (ufw) и проверяем, что повторный приезд бригады ничего не ломает и не переставляет.

## Зачем

Это веха модуля и кусок портфолио: роль, которую можно показать на собеседовании, с линтером и автотестом в CI. В репозитории курса она лежит в [`ansible/`](https://github.com/arsjulvorob8888/devops-path/tree/main/ansible), а джоб `ansible` в CI проверяет её на двух контейнерах при каждом коммите.

## Схема

```mermaid
flowchart LR
  B["mkdocs build → site.tar.gz"] --> P["ansible-playbook site.yml<br/>-e web_site_archive=…"]
  P --> W1["web1: nginx + сайт + /healthz"]
  P --> W2["web2: nginx + сайт + /healthz"]
  P -. "только на ВМ" .-> F["ufw: deny incoming, allow 22, 80"]
  W1 --> C["curl /healthz → ok"]
  W2 --> C
```

## Практика (3 ч)

### 1. Деплой и firewall в роли (1 ч)

Возьмите роль из урока 4 и замените задачу «Страница-заглушка» двумя задачами — архив сборки, если он передан, иначе заглушка. В конце добавьте firewall отдельным файлом. Итоговый `roles/web/tasks/main.yml`:

```yaml
---
- name: Пакеты nginx и ufw
  ansible.builtin.apt:
    name: [nginx, ufw]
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

- name: Сайт из архива сборки (mkdocs build)
  ansible.builtin.unarchive:
    src: "{{ web_site_archive }}"
    dest: "{{ web_root }}"
    owner: www-data
    group: www-data
  when: web_site_archive | length > 0

- name: Страница-заглушка, если архива нет
  ansible.builtin.template:
    src: index.html.j2
    dest: "{{ web_root }}/index.html"
    owner: www-data
    group: www-data
    mode: "0644"
  when: web_site_archive | length == 0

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

- name: Firewall
  ansible.builtin.import_tasks: firewall.yml
  when: web_firewall_enabled | bool
```

`roles/web/tasks/firewall.yml`:

```yaml
---
- name: Firewall — разрешённые порты
  community.general.ufw:
    rule: allow
    port: "{{ item }}"
    proto: tcp
  loop: "{{ web_allowed_tcp_ports }}"

- name: Firewall — запрет остального и включение
  community.general.ufw:
    state: enabled
    policy: deny
    direction: incoming
```

Добавьте в `defaults/main.yml`:

```yaml
# Путь на машине управления к site.tar.gz; пусто — ставим страницу-заглушку
web_site_archive: ""
web_allowed_tcp_ports: [22, 80]
web_firewall_enabled: true
```

И `requirements.yml` с `community.general` из урока 4.

!!! danger "Firewall и SSH"
    Порядок задач важен: сначала правило `allow 22`, потом `policy: deny` и включение. Перепутаете — потеряете доступ к серверу. На ВМ в Cloud.ru держите открытой вторую SSH-сессию или серийную консоль, пока не убедитесь, что новое подключение проходит.

### 2. Стенд Docker (1 ч)

В обычном контейнере ufw не работает: у контейнера нет прав на iptables. На стенде мы получили `problem running iptables … Permission denied (you must be root)`, хотя задача шла от root. Поэтому в инвентаре стенда firewall выключен переменной:

```ini
# Учебный стенд: два контейнера ansible-lab (см. lab/Dockerfile и README)
[web]
web1 ansible_port=2221
web2 ansible_port=2222

[web:vars]
ansible_host=127.0.0.1
ansible_user=student
ansible_ssh_private_key_file=~/.ssh/ansible_lab
ansible_python_interpreter=/usr/bin/python3
# В контейнерах ufw не работает (нет прав на iptables). На настоящих ВМ уберите эту строку.
web_firewall_enabled=false
```

```bash
cd ~/projects/DevOps-MyPath && mkdocs build && tar -czf /tmp/site.tar.gz -C site .
cd ~/ansible-lab
ansible-galaxy collection install -r requirements.yml
ansible-playbook site.yml -e web_site_archive=/tmp/site.tar.gz   # web1 changed=8 …
ansible-playbook site.yml -e web_site_archive=/tmp/site.tar.gz   # web1 changed=0, web2 changed=0
curl -s localhost:18081/healthz                                  # ok
curl -s localhost:18082/m9/ | grep -o '<title>[^<]*'             # <title>О модуле - devops-path
curl -sI localhost:18081/ | grep -i x-frame                      # X-Frame-Options: DENY
ansible-lint                                                      # profile 'production' … passed
```

Эти шаги в точности выполняет джоб CI — мы прогнали их на чистых контейнерах: первый прогон `changed=8`, второй `changed=0` на обоих хостах.

### 3. CI: джоб ansible (30 мин)

Добавьте в `.github/workflows/ci.yml` джоб, который берёт артефакт `site` из джоба `build` (M7) и проверяет роль:

```yaml
  ansible:
    needs: [build]
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: ansible
    steps:
      - uses: actions/checkout@<sha> # v7.0.1
      - uses: actions/setup-python@<sha> # v7.1.0
        with:
          python-version: "3.12"
      - uses: actions/download-artifact@<sha> # v7.0.0
        with:
          name: site
          path: site
      - run: pip install ansible-core==2.21.7 ansible-lint==26.11.1
      - run: ansible-galaxy collection install -r requirements.yml
      - run: ansible-lint
      # дальше: ssh-keygen, docker build lab/, два контейнера, два прогона, curl
```

Полная версия — в [ci.yml курса](https://github.com/arsjulvorob8888/devops-path/blob/main/.github/workflows/ci.yml). Проверка второго прогона там такая: `test "$(grep -cE '^web[12] .*changed=0 ' second.log)" -eq 2`.

### 4. По желанию: ВМ в Cloud.ru (30 мин, ≈ 3 ₽)

Поднимите лабу M8 (`terraform apply` в `infra/`), скопируйте `inventory/cloudru.ini.example` в `inventory/cloudru.ini`, подставьте адреса из `terraform output` и запустите `ansible-playbook -i inventory/cloudru.ini site.yml -e web_site_archive=/tmp/site.tar.gz`. Здесь firewall включится по-настоящему: проверьте `ansible web -i inventory/cloudru.ini -b -a "ufw status"`. Затем `terraform destroy`.

!!! warning "Частые ошибки"
    - **`unarchive` падает с `Failed to find handler`.** На сервере нет `tar` или `gzip`; в Ubuntu они есть, в минимальных образах ставьте пакетом.
    - **Сайт обновился не на всех хостах.** Плей упал на одном хосте, остальные продолжили. Для выката по одному — `serial: 1` и `max_fail_percentage: 0`.
    - **Старые файлы остаются.** `unarchive` не удаляет файлы, которых нет в новом архиве. Для чистого деплоя распаковывайте в новый каталог релиза и переключайте симлинк `current`.
    - **`changed` при каждом прогоне у `unarchive`.** Бывает, если владельцы файлов в архиве и `owner:` в задаче не совпадают. Задайте `owner`/`group` явно, как в роли.

## Квиз

<div class="dp-quiz" data-quiz="m9-06"></div>

## На собеседовании

??? question "Какие существуют способы автоматического запуска плейбуков?"
    **Хороший ответ.** Из CI/CD: джоб в GitLab CI или GitHub Actions запускает `ansible-playbook` после сборки, как у нас. По расписанию: cron или systemd-таймер с `ansible-pull`, когда сервер сам забирает плейбуки из Git. Через AWX или Red Hat Ansible Automation Platform — веб-интерфейс, права, расписания, журнал запусков. По событию — Event-Driven Ansible реагирует на алерты мониторинга. Плюс Terraform может вызвать Ansible после создания ВМ.

<div class="dp-done" data-id="m9-lab" data-xp="50" data-label="Лаба: роль web — nginx, firewall и деплой"></div>
<div class="dp-done" data-id="m9-06"></div>

**Источники:** [unarchive](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/unarchive_module.html), [community.general.ufw](https://docs.ansible.com/projects/ansible/latest/collections/community/general/ufw_module.html), [Контроль ошибок и max_fail_percentage](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_error_handling.html), [ansible-pull](https://docs.ansible.com/projects/ansible/latest/cli/ansible-pull.html), [AWX](https://github.com/ansible/awx), [UFW в Ubuntu](https://documentation.ubuntu.com/server/how-to/security/firewalls/).
