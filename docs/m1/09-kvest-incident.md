# 9. Практика: квест «Ночной вызов»

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

<div class="dp-lesson-strip" markdown>
**Завершение модуля · шаг 6 из 7** · [карта модуля](index.md)
</div>

!!! danger "03:12. Звонит дежурный телефон"
    «Сервис `quest-app` лежит, сервер тормозит, мониторинг кричит, что место на диске тает. Почини до утра». Подтверждение починки — скрипт `quest-check`. Он должен показать три зелёные галочки.

!!! abstract "Цель квеста и зачем это в работе"
    **Цель:** применить всё из модуля M1 на «сломанной» системе без готовых команд: найти три неисправности (права, процесс, место на диске), починить и записать постмортем.
    **Зачем DevOps-инженеру:** дежурство — это порядок действий в стрессе: сначала общая картина, потом по одной аномалии. Постмортем без поиска виноватых — то, о чём спрашивают на собеседовании.

!!! note "Перед квестом"
    Квест — итоговое повторение, поэтому новых тем в нём нет. Если одна из строк ниже вызывает сомнение, сначала вернись к уроку.

| Симптом | Где разобран инструмент |
|---|---|
| сервис не стартует | урок 6: `systemctl status`, `journalctl -u` |
| «Permission denied» на конфиг | урок 4: `ls -l`, `chmod`, `namei -l` |
| CPU 100 % | урок 5: `top`, `ps`, `kill`, `pkill` |
| место «тает» | урок 7: `df -h`, `du`, `/proc/PID/fd`, `lsof +L1` |

## Подготовка (5 мин)

Скопируйте блок целиком в терминал WSL2. Скрипт ломает учебный сервис, ваша система не пострадает: всё живёт в `/opt/quest` и `/etc/quest`. Нужен systemd (урок 6).

Читать скрипт не нужно: это «декорации» квеста. Для любопытных: он создаёт сервис `quest-app` с конфигом, который сервис не может прочитать, запускает процесс-«пожиратель» CPU и удаляет большой файл, который кто-то продолжает держать открытым. А `quest-check` проверяет, что три проблемы устранены. Если хочешь потренировать heredoc и `tee`, разбери блок после квеста.

```bash
sudo mkdir -p /etc/quest /opt/quest
echo "PORT=8080" | sudo tee /etc/quest/app.conf >/dev/null && sudo chmod 600 /etc/quest/app.conf
sudo tee /opt/quest/app.sh >/dev/null <<'SH'
#!/usr/bin/env bash
set -e
source /etc/quest/app.conf
while true; do echo "app ok on port $PORT"; sleep 10; done
SH
printf '#!/bin/sh\nwhile :; do :; done\n' | sudo tee /opt/quest/quest-hog >/dev/null
sudo chmod 755 /opt/quest/app.sh /opt/quest/quest-hog
sudo tee /etc/systemd/system/quest-app.service >/dev/null <<'UNIT'
[Unit]
Description=Quest app
[Service]
ExecStart=/opt/quest/app.sh
User=nobody
Restart=on-failure
RestartSec=1
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now quest-app
nohup /opt/quest/quest-hog >/dev/null 2>&1 &
sudo nohup bash -c 'exec 3>/opt/quest/huge.log; dd if=/dev/zero bs=1M count=300 >&3 2>/dev/null; rm /opt/quest/huge.log; exec sleep infinity' >/dev/null 2>&1 &
sudo tee /usr/local/bin/quest-check >/dev/null <<'SH'
#!/usr/bin/env bash
ok=0
systemctl is-active --quiet quest-app && echo "✅ quest-app работает" || { echo "❌ quest-app не работает"; ok=1; }
pgrep -f quest-hog >/dev/null && { echo "❌ кто-то съедает CPU"; ok=1; } || echo "✅ CPU свободен"
[ -n "$(sudo find /proc/[0-9]*/fd -lname '*huge.log (deleted)' 2>/dev/null)" ] && { echo "❌ место держит удалённый файл"; ok=1; } || echo "✅ место освобождено"
[ $ok -eq 0 ] && echo "🏆 Квест пройден!"
exit $ok
SH
sudo chmod 755 /usr/local/bin/quest-check
quest-check
```

## Новые команды для расследования

Всё остальное ты уже знаешь по урокам 4–7. Ниже — то, что встретится впервые (в подсказках и разборе). Флаги сверены по `--help`.

| Команда | Что делает | Полная форма флага |
|---|---|---|
| `systemctl --failed` | показывает упавшие юниты | `--failed` (только длинная) |
| `systemctl reset-failed имя` | сбросить счётчик неудач, иначе после нескольких падений подряд systemd откажется стартовать сервис («start request repeated too quickly») | — |
| `systemctl is-active --quiet имя` | код выхода 0, если сервис активен; ничего не печатает (`--quiet`, `-q`) | `--quiet` / `-q` |
| `pkill -f шаблон` | послать сигнал (по умолчанию SIGTERM) всем процессам, у которых командная строка подходит под шаблон | `-f` / `--full` |
| `top`, затем `Shift+P` | сортировка по CPU | — |
| `find /proc/*/fd -lname '*(deleted)'` | найти удалённые, но открытые файлы без `lsof` (`-lname` — искать ссылки, чей текст подходит под шаблон) | — |
| `chmod 644 файл` | дать всем право чтения (урок 4) | — |

!!! warning "Осторожно с `pkill -f`"
    Шаблон ищется по всей командной строке, поэтому слишком общий шаблон заденет лишние процессы. Перед убийством проверь тем же шаблоном: `pgrep -af шаблон`.

### Порядок дежурного (по методу из урока 5)

1. **Общая картина:** `uptime`, `top`, `df -h`, `systemctl --failed`.
2. **Одна аномалия за раз.** Для каждой: симптом → гипотеза → проверка → исправление.
3. **Записывай каждую команду** в таймлайн: он пригодится в постмортеме.
4. **Проверка:** `quest-check` должен показать три зелёные галочки.

### Проверь: мини-проверка перед квестом

Сервис падает сразу после старта, `journalctl -u` пишет «Permission denied» на файл `/etc/quest/app.conf`. Что проверишь первым?

??? success "Ответ"
    Права и владельца файла (`ls -l /etc/quest/app.conf`) и пользователя, от которого запущен сервис (`User=` в unit-файле). Для цепочки каталогов — `namei -l`.

## Задание

Найдите и устраните **три проблемы**. Записывайте каждую команду, которую запускаете: это будет ваш таймлайн для постмортема. Не подглядывайте в подсказки сразу. Каждая открытая подсказка — минус к самоуважению, но не к XP 😉

??? tip "Подсказка 1: с чего начать"
    Начните с общей картины: `uptime`, `top`, `df -h`, `systemctl --failed`. Затем разберите каждую аномалию отдельно.

??? tip "Подсказка 2: сервис"
    `systemctl status quest-app` и `journalctl -u quest-app -n 20`. От какого пользователя запускается сервис и может ли он прочитать свой конфиг? После исправления сервис может отказаться стартовать с ошибкой «start request repeated too quickly». Помогает `sudo systemctl reset-failed quest-app`.

??? tip "Подсказка 3: CPU"
    В `top` нажмите ++shift+p++ — сортировка по CPU. Как вежливо, а если не помогает, то невежливо завершить процесс?

??? tip "Подсказка 4: диск"
    `df` и `du` расходятся? Файл удалён, но кто-то держит его открытым: `sudo lsof +L1` или `sudo find /proc/*/fd -lname '*(deleted)'`.

??? success "Разбор (открывайте после решения)"
    1. Конфиг `/etc/quest/app.conf` с правами 600 и владельцем root. Сервис работает от `nobody`, `source` падает, и `set -e` завершает скрипт, получается цикл перезапусков. Решение: `sudo chmod 644 /etc/quest/app.conf` (или `chgrp nogroup` + `640`), затем `sudo systemctl reset-failed quest-app && sudo systemctl restart quest-app`.
    2. `quest-hog` — бесконечный цикл на 100 % CPU. Решение: `pkill -f quest-hog`, то есть SIGTERM.
    3. Процесс `sleep` держит дескриптор удалённого файла на 300 МБ. Решение: найти PID через `lsof +L1` и `sudo kill PID`. На проде в таком случае перезапускают сервис или делают `truncate` через `/proc/PID/fd/N`.

<div class="dp-done" data-id="m1-quest" data-xp="100" data-label="Квест «Ночной вызов» пройден"></div>

## Постмортем (30 мин)

Создайте `notes/postmortem-m1.md` по шаблону. Постмортем пишут **без поиска виноватых**. Это навык, о котором спрашивают на собеседованиях.

```markdown title="notes/postmortem-m1.md — шаблон"
# Постмортем: quest-app недоступен
- **Что произошло:** …
- **Влияние:** сервис недоступен N минут, CPU 100 %, −300 МБ диска
- **Таймлайн:** 03:12 алерт → 03:15 uptime/top → …
- **Корневые причины:** 1) … 2) … 3) …
- **Что сработало хорошо / плохо:** …
- **Действия:** мониторинг прав конфигов, лимит CPU (systemd CPUQuota=), ротация логов вместо rm
```

## Уборка

```bash
sudo systemctl disable --now quest-app; sudo pkill -f quest-hog; sudo pkill -f 'sleep infinity'
sudo rm -rf /opt/quest /etc/quest /etc/systemd/system/quest-app.service /usr/local/bin/quest-check && sudo systemctl daemon-reload
```

!!! tip "Главное запомнить"
    Сначала общая картина, потом по одной проблеме. `systemctl status` и `journalctl -u` — для сервисов, `ls -l` и `namei -l` — для прав, `top`, `ps` и `kill` — для процессов, `df`, `du` и `/proc/PID/fd` — для места. Таймлайн из команд превращается в постмортем: что произошло, влияние, причины, действия, без поиска виноватых.

!!! example "Практическое задание из работы (30 мин)"
    Постмортем выше и есть задание: напиши `notes/postmortem-m1.md` (ветка и PR) по шаблону. Добавь в раздел «Действия» два пункта своими словами: что бы ты настроил, чтобы эта поломка не повторилась (например, права конфигов в проверке деплоя, лимит CPU `CPUQuota=`, ротация логов вместо `rm`). Ожидаемый результат: заполненный файл с таймлайном из твоих реальных команд.

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m1-09"></div>

## На собеседовании

??? question "Приложение или сервер работает медленно. С чего начнёте?"
    **Хороший ответ.** От общего к частному, по методу USE: utilization, saturation, errors для каждого ресурса.

    1. `uptime` — load average, `top`/`htop` — CPU, память, кто лидирует.
    2. `free -h` и `vmstat 1` — память, swap, `iowait`.
    3. `df -h` и `df -i` — диск, `iostat -x 1` — нагрузка на диск.
    4. `ss -s` и `ss -ltnp` — соединения.
    5. `journalctl -p err -b` и `dmesg -T` — ошибки и OOM.

    Отдельно уточняю: что изменилось (релиз, нагрузка), все ли пользователи и регионы затронуты, когда началось.

??? question "Пользователи жалуются на медленные ответы. Каков ваш порядок действий как дежурного?"
    **Хороший ответ.** Подтвердить проблему метриками и логами. Оценить масштаб и влияние. Остановить кровотечение: откатить релиз, добавить ресурсы, переключить трафик. Сообщить статус команде. Найти и устранить корневую причину. Написать постмортем без поиска виноватых, с задачами на улучшение.

<div class="dp-done" data-id="m1-09"></div>

<div class="dp-lesson-nav" markdown>
[← Практика: ВМ в облаке](08-laba-vm-cloudru.md){ .md-button }
[Итог модуля →](itog-modulya.md){ .md-button .md-button--primary }
</div>
