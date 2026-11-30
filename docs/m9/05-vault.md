# 5. Ansible Vault и секреты

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопрос: что такое Ansible Vault</span>

## Термин

- **Ansible Vault** — встроенное шифрование AES256 для переменных и файлов. Зашифрованный файл начинается со строки `$ANSIBLE_VAULT;1.1;AES256` и спокойно хранится в Git.
- **Пароль Vault** — общий ключ для расшифровки. Его вводят (`--ask-vault-pass`), берут из файла (`--vault-password-file`) или из скрипта, который достаёт пароль из менеджера секретов.
- **Vault ID** — метка пароля: `--vault-id prod@файл`. Разные пароли для dev и prod; метка видна в заголовке: `$ANSIBLE_VAULT;1.2;AES256;prod`.
- **`encrypt_string`** — зашифровать одно значение и вставить его прямо в YAML как `!vault |`.
- **`no_log: true`** — не показывать результат задачи в выводе и логах, даже при ошибке.

!!! example "Аналогия"
    Vault — сейф с кодовым замком в общем офисе. Сам сейф стоит на виду (файл в Git), содержимое видит только тот, кто знает код. Код не пишут на сейфе — его хранят отдельно.

## Зачем

Плейбукам нужны пароли баз, токены API, ключи. Без Vault они либо лежат открытым текстом в репозитории, либо передаются вручную и теряются. С Vault секреты версионируются вместе с кодом, а доступ решается одним паролем, который хранится в CI или менеджере секретов.

## Схема

```mermaid
flowchart LR
  G["Git: group_vars/web/vault.yml<br/>$ANSIBLE_VAULT;1.1;AES256…"] --> A["ansible-playbook"]
  P["пароль Vault<br/>секрет CI или менеджер паролей"] --> A
  A -- "расшифровка в памяти" --> T["template app.env.j2"]
  T --> S["сервер: /etc/app.env, mode 0600"]
```

## Практика (2 ч)

1. **Зашифруйте файл.** Пароль сохраните в файл вне репозитория с правами 600 — так его не придётся вводить на каждом шаге:

```bash
mkdir -p ~/ansible-lab/l5 && cd ~/ansible-lab/l5
read -rs VPASS && printf '%s\n' "$VPASS" > ~/.vault_lab && chmod 600 ~/.vault_lab && unset VPASS
printf 'db_password: "S3cret-demo"\n' > secrets.yml
ansible-vault encrypt --vault-password-file ~/.vault_lab secrets.yml   # Encryption successful
head -1 secrets.yml          # $ANSIBLE_VAULT;1.1;AES256
ansible-vault view --vault-password-file ~/.vault_lab secrets.yml
ansible-vault edit --vault-password-file ~/.vault_lab secrets.yml      # откроет $EDITOR
```

2. **Одна строка в YAML:**

```bash
ansible-vault encrypt_string --vault-password-file ~/.vault_lab 'S3cret-demo' --name db_password
# db_password: !vault |
#           $ANSIBLE_VAULT;1.1;AES256
#           6233…
```

Так удобно, когда в файле переменных один секрет среди обычных значений. Но целый файл `vault.yml` проще ревьюить и перешифровывать.

3. **Плейбук с секретом** `pb.yml`:

```yaml
---
- name: Секрет из Vault
  hosts: localhost
  gather_facts: false
  vars_files: [secrets.yml]
  tasks:
    - name: Длина пароля — сам пароль не выводим
      ansible.builtin.debug:
        msg: "{{ db_password | length }}"

    - name: Секрет в файл с правами 600
      ansible.builtin.copy:
        content: "{{ db_password }}"
        dest: "{{ lookup('env', 'HOME') }}/ansible-lab/l5/out.txt"
        mode: "0600"
      no_log: true
```

```bash
ansible-playbook pb.yml --vault-password-file ~/.vault_lab   # "msg": 11
ansible-playbook pb.yml      # ERROR: Attempting to decrypt but no vault secrets found
```

4. **no_log в деле.** Добавьте задачу `ansible.builtin.command: "false {{ db_password }}"` с `no_log: true`. Она упадёт, но вместо команды с паролем вы увидите `"censored": "the output has been hidden due to the fact that 'no_log: true' was specified for this result"`. Мы проверили это на ansible-core 2.21.

5. **Разные пароли и смена пароля:**

```bash
ansible-vault encrypt --vault-id prod@$HOME/.vault_prod prod.yml   # заголовок …;1.2;AES256;prod
ansible-vault rekey --vault-id prod@$HOME/.vault_prod --new-vault-id prod@$HOME/.vault_new prod.yml
```

После `rekey` старый пароль больше не подходит: `Decryption failed (no vault secrets were found that could decrypt)`.

6. **Vault в CI.** Пароль кладут в секрет CI (`ANSIBLE_VAULT_PASSWORD` в GitHub Actions или masked-переменная GitLab из M7) и перед запуском пишут во временный файл:

```bash
umask 077 && printf '%s\n' "$ANSIBLE_VAULT_PASSWORD" > "$RUNNER_TEMP/vault_pass"
ansible-playbook site.yml --vault-password-file "$RUNNER_TEMP/vault_pass"
```

!!! warning "Частые ошибки"
    - **Пароль Vault в репозитории** рядом с зашифрованными файлами. Тогда шифрования нет. Файл пароля — в `.gitignore` и вне каталога проекта.
    - **Секрет в выводе.** `debug: var=db_password`, `-vvv` или упавшая задача `shell` напечатают значение в лог CI. Для задач с секретами — `no_log: true`.
    - **Зашифровали и забыли расшифровать для ревью.** Diff зашифрованного файла бессмыслен. Помогает `ansible-vault view` или настройка `git diff` с `textconv`.
    - **Один пароль на всё навсегда.** Ушёл сотрудник — нужен `rekey` и смена самих секретов, ведь старые значения он видел.

## Квиз

<div class="dp-quiz" data-quiz="m9-05"></div>

## На собеседовании

??? question "Что такое Ansible Vault?"
    **Хороший ответ.** Встроенный механизм шифрования AES256 для секретов: целых файлов (`ansible-vault encrypt`) или отдельных значений (`encrypt_string`). Зашифрованные файлы хранят в Git вместе с кодом, а при запуске Ansible расшифровывает их в памяти по паролю: `--ask-vault-pass`, `--vault-password-file` или скрипт, который берёт пароль из менеджера секретов. Vault ID позволяет иметь разные пароли для окружений. Для больших команд часто используют внешние хранилища, например HashiCorp Vault, через lookup-плагины. Vault не скрывает значения в выводе — для этого `no_log`.

<div class="dp-done" data-id="m9-05"></div>

**Источники:** [Ansible Vault](https://docs.ansible.com/projects/ansible/latest/vault_guide/index.html), [Шифрование содержимого](https://docs.ansible.com/projects/ansible/latest/vault_guide/vault_encrypting_content.html), [Пароли и Vault ID](https://docs.ansible.com/projects/ansible/latest/vault_guide/vault_managing_passwords.html), [no_log](https://docs.ansible.com/projects/ansible/latest/reference_appendices/logging.html#protecting-sensitive-data-with-no-log), [ansible-vault CLI](https://docs.ansible.com/projects/ansible/latest/cli/ansible-vault.html).
