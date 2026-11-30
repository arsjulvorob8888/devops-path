# 1. Ansible: основы и инвентарь

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">💸 0 ₽ (WSL2 и Docker из M6)</span> <span class="dp-chip">🎤 вопросы: как Ansible узнаёт состояние машины, какие утилиты знаете</span>

## Термин

- **Ansible** — инструмент управления конфигурацией. С вашей машины (**control node**) он подключается к серверам (**managed nodes**) по SSH, копирует туда маленькую программу-модуль на Python, выполняет её и удаляет. Агент на серверах не нужен — только SSH и Python.
- **Инвентарь (inventory)** — список серверов и групп: `[web]`, `[db]`. Пишется в INI или YAML. Группа `all` есть всегда.
- **Модуль** — единица работы: `apt` ставит пакет, `copy` кладёт файл, `service` управляет службой. Модуль сам проверяет текущее состояние и меняет только то, что отличается.
- **Ad-hoc команда** — разовый вызов модуля без плейбука: `ansible web -m ping`.
- **Факты (facts)** — сведения о сервере, которые Ansible собирает модулем `setup` в начале работы: ОС, адреса, память, диски.

!!! example "Аналогия"
    Terraform из M8 строит дом: стены, двери, электричество. Ansible — бригада отделочников: заходит в готовый дом по ключу (SSH) и расставляет мебель по плану. Агенту-сторожу в каждом доме платить не нужно.

## Зачем

Ansible упоминается в 64 % вакансий нашей выборки hh.ru (325 вакансий) — почти так же часто, как GitLab CI. Даже там, где всё в Kubernetes, кто-то настраивает сами узлы, базы и балансировщики, и часто это делают плейбуками.

## Схема

```mermaid
flowchart LR
  C["control node<br/>ваш WSL2: ansible, инвентарь, плейбуки"] -- "SSH + Python-модуль" --> W1["web1"]
  C -- SSH --> W2["web2"]
  C -- SSH --> D["db1"]
  W1 -. "результат JSON: ok / changed / failed" .-> C
```

## Практика (3 ч)

1. **Установите Ansible** в WSL2 через pipx, чтобы не смешивать с системным Python:

```bash
sudo apt install -y pipx && pipx ensurepath   # перезапустите терминал
pipx install --include-deps ansible
pipx install ansible-lint
ansible --version
```

На Ubuntu 24.04 стоит Python 3.12, поэтому pipx поставит пакет `ansible` 14 с `ansible-core` 2.21. Это нормально: свежий `ansible-core` 2.22 требует Python 3.13 на машине управления. Пакет `ansible` уже содержит популярные коллекции, например `community.general`.

2. **Поднимите стенд — два «сервера» в Docker.** Это контейнеры Ubuntu 24.04 с SSH, Python и пользователем `student` с sudo:

```bash
mkdir -p ~/ansible-lab/lab && cd ~/ansible-lab
ssh-keygen -t ed25519 -N '' -f ~/.ssh/ansible_lab
cp ~/.ssh/ansible_lab.pub lab/id_ed25519.pub
cat > lab/Dockerfile <<'DF'
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends openssh-server python3 sudo \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -m -s /bin/bash student \
 && echo 'student ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/student \
 && mkdir -p /run/sshd /home/student/.ssh && chmod 700 /home/student/.ssh
COPY id_ed25519.pub /home/student/.ssh/authorized_keys
RUN chown -R student:student /home/student/.ssh && chmod 600 /home/student/.ssh/authorized_keys
EXPOSE 22
CMD ["/usr/sbin/sshd", "-D", "-e"]
DF
docker build -t ansible-lab:24.04 lab/
for i in 1 2; do docker run -d --name web$i --hostname web$i -p 127.0.0.1:222$i:22 -p 127.0.0.1:1808$i:80 ansible-lab:24.04; done
```

3. **Инвентарь и `ansible.cfg`** в `~/ansible-lab`:

```ini
# inventory.ini
[web]
web1 ansible_port=2221
web2 ansible_port=2222

[web:vars]
ansible_host=127.0.0.1
ansible_user=student
ansible_ssh_private_key_file=~/.ssh/ansible_lab
ansible_python_interpreter=/usr/bin/python3
```

```ini
# ansible.cfg
[defaults]
inventory = inventory.ini
# стенд пересоздаётся, ключи хостов меняются; на настоящих серверах проверку не выключайте
host_key_checking = False
```

4. **Первые команды:**

```bash
ansible-inventory --graph                 # @all → @web → web1, web2
ansible web -m ping                       # web1 | SUCCESS => "ping": "pong"
ansible web -a "uptime"                   # модуль command по умолчанию
ansible web1 -m setup -a "filter=ansible_distribution*"   # факты: Ubuntu 24.04
ansible web -m apt -a "name=tree state=present update_cache=true" -b   # CHANGED
ansible web -m apt -a "name=tree state=present" -b                     # SUCCESS: уже стоит
```

Обратите внимание: первый `apt` вернул `CHANGED`, второй — `SUCCESS` без изменений. Модуль сначала проверил состояние. Это и есть **идемпотентность**, к ней мы вернёмся в каждом уроке.

5. **Утилиты Ansible:** `ansible` (ad-hoc), `ansible-playbook` (плейбуки), `ansible-inventory` (посмотреть инвентарь), `ansible-doc` (справка по модулям: `ansible-doc ansible.builtin.apt`), `ansible-galaxy` (роли и коллекции), `ansible-vault` (шифрование), `ansible-config` (настройки), `ansible-lint` (отдельный пакет, линтер).

!!! warning "Частые ошибки"
    - **`UNREACHABLE … Connection refused`.** Не тот порт или контейнер не запущен: `docker ps`, `ssh -i ~/.ssh/ansible_lab -p 2221 student@127.0.0.1`.
    - **`Missing sudo password` или `Permission denied` у `apt`.** Забыли `-b` (`--become`) — модулю нужен root.
    - **`ansible.cfg` не подхватывается.** Ansible не читает конфиг из каталога, доступного всем на запись (например, `/mnt/c/...` в WSL2). Держите проект в домашнем каталоге Linux.
    - **`-a "apt install …"` вместо модуля `apt`.** Команда выполнится, но всегда будет `CHANGED`, и Ansible не узнает, что пакет уже стоит.

## Квиз

<div class="dp-quiz" data-quiz="m9-01"></div>

## На собеседовании

??? question "Как Ansible узнаёт текущее состояние машины?"
    **Хороший ответ.** Двумя способами. В начале плейбука модуль `setup` собирает факты: ОС, сеть, диски, память — они доступны как `ansible_facts`. А каждый модуль при выполнении сам проверяет нужный ресурс: `apt` смотрит, установлен ли пакет, `copy` сравнивает контрольные суммы, и меняет только то, что отличается. Поэтому в отчёте есть `ok` и `changed`. Отдельного агента и базы состояния, как state у Terraform, у Ansible нет.

??? question "Какие утилиты Ansible вы знаете и для чего они?"
    **Хороший ответ.** `ansible` — разовые команды по группе хостов; `ansible-playbook` — запуск плейбуков; `ansible-inventory --graph` — проверить инвентарь; `ansible-doc` — документация модулей офлайн; `ansible-galaxy` — роли и коллекции, в том числе `role init` и установка по `requirements.yml`; `ansible-vault` — шифрование секретов; `ansible-config dump --only-changed` — какие настройки изменены. Отдельно ставятся `ansible-lint` и `molecule` для тестов ролей.

<div class="dp-done" data-id="m9-01"></div>

**Источники:** [Установка Ansible](https://docs.ansible.com/projects/ansible/latest/installation_guide/intro_installation.html), [Инвентарь](https://docs.ansible.com/projects/ansible/latest/inventory_guide/intro_inventory.html), [Ad-hoc команды](https://docs.ansible.com/projects/ansible/latest/command_guide/intro_adhoc.html), [Утилиты командной строки](https://docs.ansible.com/projects/ansible/latest/command_guide/command_line_tools.html), [ansible.cfg и безопасность каталога](https://docs.ansible.com/projects/ansible/latest/reference_appendices/config.html#avoiding-security-risks-with-ansible-cfg-in-the-current-directory), [Версии ansible-core и Python](https://docs.ansible.com/projects/ansible/latest/reference_appendices/release_and_maintenance.html).
