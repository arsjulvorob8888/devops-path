# 6. Службы и журналы: systemd

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">🎤 вопросы: загрузка, unit, Type=, runlevel/target, journalctl, cron</span>

<div class="dp-lesson-strip" markdown>
**Урок 6 из 7** · [карта модуля](index.md)
</div>

!!! abstract "Цель урока и зачем это в работе"
    **Цель:** понимать, что systemd запускает все сервисы и хранит их логи в журнале; уметь посмотреть статус сервиса, прочитать его журнал и написать простой unit-файл.
    **Зачем DevOps-инженеру:** на ВМ почти всё (приложение, nginx, экспортёр метрик) запускается через systemd. «Сервис упал, почему?» решается двумя командами: `systemctl status` и `journalctl -u`.

| Этап | Тема | Команды |
|---|---|---|
| 1 | Что такое systemd, unit, target, journald | — (понятия) |
| 2 | Смотрим сервисы | `ps -p 1 -o comm=`, `systemctl status`, `systemctl list-units`, `systemctl get-default` |
| 3 | Управляем сервисами | `systemctl start/stop/restart`, `enable/disable`, `--now`, `daemon-reload` |
| 4 | Читаем журнал | `journalctl -u`, `-f`, `-n`, `-p`, `--since`, `-b` |
| 5 | Свой сервис | unit-файл, `sudo tee`, heredoc |
| 6 | Практическое задание | «сервис упал ночью» |

!!! note "Нужен systemd"
    В WSL2 systemd обычно уже включён (проверка в практике). В учебных контейнерах и на облачной ВМ он тоже есть. Примеры вывода ниже — типичные для Ubuntu с systemd: номера PID, время и размеры у тебя будут другие.

## Термин

**systemd** — система инициализации и менеджер сервисов. Ядро запускает её первой (PID 1), а она поднимает всё остальное и следит за этим. Единица управления — **unit**: `.service` (сервис), `.timer` (расписание), `.socket`, `.mount`, `.target` (группа юнитов, аналог старых runlevel).

**journald** собирает логи всех сервисов и ядра в один журнал. Читают его командой `journalctl`.

!!! example "Аналогия"
    systemd — администратор гостиницы. По списку (unit-файлам) он утром открывает кухню, ресепшен и бассейн в правильном порядке (зависимости `After=`, `Wants=`). Если повар упал в обморок, вызывает замену (`Restart=on-failure`). Всё, что произошло за день, записывает в один журнал (journald).

## Зачем

Любой ваш сервис на ВМ — приложение, nginx, экспортёр метрик — запускается через systemd. Писать unit-файл, смотреть `status` и читать `journalctl` — ежедневная работа DevOps.

## Схема: загрузка Linux

```mermaid
flowchart LR
  A[UEFI/BIOS] --> B[Загрузчик GRUB] --> C[Ядро + initramfs] --> D[systemd PID 1] --> E[sysinit.target] --> F[multi-user.target<br>сеть, ssh, ваши сервисы] --> G[graphical.target<br>если есть GUI]
```

## Карточки команд урока

Флаги сверены по `--help` (systemd, Debian/Ubuntu). Для `systemctl` на первом месте стоит **действие**, потом **имя юнита**.

### ps -p 1 -o comm= — кто запущен первым

`-p 1` (`--pid 1`) — процесс с PID 1. `-o comm=` (`--format`) — показать только имя команды; знак `=` убирает заголовок. В systemd-системе ответ `systemd`.

### systemctl — управлять сервисами

`systemctl` — **system** **c**on**t**ro**l**, «пульт управления системой».

| Команда | Что делает |
|---|---|
| `systemctl status nginx` | состояние, последние строки лога |
| `sudo systemctl start nginx` / `stop` / `restart` | запустить / остановить / перезапустить |
| `sudo systemctl enable nginx` | включить автозапуск при загрузке |
| `sudo systemctl disable nginx` | выключить автозапуск |
| `sudo systemctl enable --now nginx` | включить автозапуск **и** сразу запустить |
| `sudo systemctl daemon-reload` | перечитать unit-файлы после правки |
| `systemctl list-units --type=service --state=running` | работающие сервисы (`--type` и `--state` — только длинные формы) |
| `systemctl get-default` | текущая цель загрузки (target): `multi-user.target` примерно соответствует старому runlevel 3 (без графики), `graphical.target` — runlevel 5 |
| `systemctl show -p MainPID --value hello` | вывести только значение свойства: PID главного процесса |

`start` и `enable` — разные вещи: `start` запускает сейчас, `enable` — «запускать при каждой загрузке». Поэтому `enable --now` делает оба шага.

```text
$ systemctl status hello
● hello.service - Hello demo service
     Loaded: loaded (/etc/systemd/system/hello.service; enabled; preset: enabled)
     Active: active (running) since Sun 2026-12-06 22:40:00 MSK; 5s ago
   Main PID: 1234 (hello.sh)
```

| Строка | Что значит |
|---|---|
| `Loaded: ... enabled` | unit-файл найден, автозапуск включён |
| `Active: active (running)` | работает; бывает `inactive (dead)` (остановлен) и `failed` (упал) |
| `Main PID` | PID главного процесса |

### journalctl — читать журнал

`journalctl` — **journal** **c**on**t**ro**l**: читает журнал journald.

| Флаг | Полная форма | Что делает |
|---|---|---|
| `-u hello` | `--unit` | только записи сервиса `hello` |
| `-f` | `--follow` | показывать новые записи по мере появления (выход: Ctrl+C) |
| `-n 50` | `--lines` | последние 50 записей |
| `-p err` | `--priority` | только важность `err` и серьёзнее |
| — | `--since "10 min ago"` | не старше указанного времени |
| `-b` | `--boot` | только с последней загрузки |
| `-r` | `--reverse` | сначала самые новые |
| — | `--no-pager` | не открывать `less`, печатать сразу |

```text
$ journalctl -u hello -n 2 --no-pager
Dec 06 22:40:05 host hello.sh[1234]: hello from host at 22:40:05
Dec 06 22:40:10 host hello.sh[1234]: hello from host at 22:40:10
```

Уровни важности от серьёзных к простым: `emerg`, `alert`, `crit`, `err`, `warning`, `notice`, `info`, `debug`.

### systemd-analyze blame — что долго грузилось

Печатает юниты, отсортированные по времени запуска. Полезно, когда сервер долго поднимается.

### Unit-файл — паспорт сервиса

Текстовый файл в `/etc/systemd/system/имя.service` из трёх секций:

| Секция | Ключ | Значение |
|---|---|---|
| `[Unit]` | `Description=` | подпись для людей |
| `[Unit]` | `After=network.target` | запускать после сети |
| `[Service]` | `ExecStart=` | **что запускать** (полный путь) |
| `[Service]` | `Type=simple` | программа остаётся на переднем плане и сама есть сервис |
| `[Service]` | `Type=` другие значения | `forking` — программа сама уходит в фон; `oneshot` — разовая задача, которая завершается; `notify` — сервис сам сообщает systemd «я готов» (через `sd_notify`), и systemd ждёт этого сигнала |
| `[Service]` | `Restart=on-failure` | перезапустить, если упала |
| `[Service]` | `RestartSec=3` | подождать 3 секунды перед перезапуском |
| `[Service]` | `User=nobody` | запускать от этого пользователя |
| `[Install]` | `WantedBy=multi-user.target` | включить в обычную загрузку при `enable` |

### sudo tee и heredoc — записать файл от root

В практике файл создаётся так:

```bash
sudo tee /etc/systemd/system/hello.service >/dev/null <<'UNIT'
...текст файла...
UNIT
```

| Часть | Что делает |
|---|---|
| `<<'UNIT'` | **heredoc** — «возьми все строки до слова `UNIT` и подай на ввод команде». Кавычки вокруг `UNIT` отключают подстановку `$` внутри |
| `tee /путь` | записывает ввод в файл (и на экран) |
| `sudo tee` | запись идёт от root |
| `>/dev/null` | экранный дубль выбросить |

Почему не `sudo echo ... > файл`? Перенаправление `>` выполняет **твоя** оболочка, а не `sudo`, поэтому в `/etc` записать не получится.

### Проверь: мини-проверка перед практикой

Ты поменял `ExecStart=` в unit-файле, но сервис ведёт себя по-старому. Какой шаг пропущен?

??? success "Ответ"
    `sudo systemctl daemon-reload` (перечитать unit-файлы), затем `sudo systemctl restart hello`.

## Практика (3 ч)

### Шаг 1. Убедиться, что systemd работает

```bash
ps -p 1 -o comm=
```

Ожидаемо: `systemd`. Если там `init`, добавь в `/etc/wsl.conf` строки `[boot]` и `systemd=true`, затем в PowerShell выполни `wsl --shutdown` и открой Ubuntu заново.

### Шаг 2. Осмотреться

```bash
systemctl list-units --type=service --state=running | head
systemctl status ssh || systemctl status cron
systemctl get-default
systemd-analyze blame | head
```

`||` значит «если левая команда не удалась, выполни правую»: в WSL может не быть `ssh`.

### Шаг 3. Свой сервис

Скрипт, который раз в 5 секунд пишет строку:

```bash
sudo tee /usr/local/bin/hello.sh >/dev/null <<'SH'
#!/usr/bin/env bash
while true; do echo "hello from $(hostname) at $(date +%T)"; sleep 5; done
SH
sudo chmod +x /usr/local/bin/hello.sh
```

`while true; do ... done` — бесконечный цикл, `$(hostname)` и `$(date +%T)` — подстановка вывода команд (урок 3, часть «Потоки, переменные и циклы»).

Unit-файл (разобран в таблице выше):

```bash
sudo tee /etc/systemd/system/hello.service >/dev/null <<'UNIT'
[Unit]
Description=Hello demo service
After=network.target

[Service]
Type=simple
ExecStart=/usr/local/bin/hello.sh
Restart=on-failure
RestartSec=3
User=nobody

[Install]
WantedBy=multi-user.target
UNIT
```

### Шаг 4. Запустить и смотреть

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now hello
systemctl status hello
journalctl -u hello -f
```

Выход из `-f` — Ctrl+C.

### Шаг 5. «Уронить» сервис

```bash
systemctl show -p MainPID --value hello     # PID, например 1234
sudo kill -9 1234                           # подставь свой PID
sleep 4; systemctl status hello
journalctl -u hello --since "10 min ago" -p info
```

Через 3 секунды systemd перезапускает сервис (`Restart=on-failure`), у него уже новый `Main PID`.

### Шаг 6. Прибраться

```bash
sudo systemctl disable --now hello
sudo rm /etc/systemd/system/hello.service /usr/local/bin/hello.sh
sudo systemctl daemon-reload
```

Задание со звёздочкой: сделай `hello.timer`, который раз в минуту запускает `oneshot`-сервис. Сравни с `crontab -e`.

### Доп. практика (после основной)

Порядок: урок → своя практика в WSL → одна лаба LabEx → квиз. Вход делаешь сам, берём только бесплатное (на странице лабы — Free Lab; замок или Pro — пропусти). Главы ChaiCode Labs по этой теме платные, их не берём.

- **LabEx, курс «Linux Commands Practice Online»** — [labex.io/courses/linux-basic-commands-practice-online](https://labex.io/courses/linux-basic-commands-practice-online): выбери одну бесплатную лабу по команде из этого урока. Общий каталог — [labex.io/learn](https://labex.io/learn).

!!! warning "Частые ошибки"
    - **Забыли `daemon-reload`** после правки unit-файла. systemd работает со старой версией.
    - **`Type=forking` для программы, которая не форкается.** systemd ждёт и падает по таймауту. Для обычной программы подходит `simple` или `exec`.
    - **Сервис от root «для простоты».** Указывайте `User=` и минимум прав. Дополнительная защита: `ProtectSystem=`, `NoNewPrivileges=` (M12).
    - **Искать логи только в `/var/log`.** У systemd-сервисов они в `journalctl -u имя`.

**Мини-тест.** Что делает `sudo systemctl enable hello` без `--now`?

- А) запускает сервис сейчас
- Б) включает автозапуск при загрузке, но сейчас не запускает
- В) перечитывает unit-файл

??? success "Ответ"
    **Б.** Сервис не запустится, пока не выполнишь `start` или не перезагрузишься. `enable --now` делает оба шага.

!!! tip "Главное запомнить"
    systemd (PID 1) запускает и перезапускает сервисы по unit-файлам. `systemctl status имя` — состояние, `journalctl -u имя -n 50` — журнал. `enable` — автозапуск, `start` — запуск сейчас. После правки unit-файла — `daemon-reload`. Логи сервиса ищи в журнале, а не только в `/var/log`.

!!! example "Практическое задание из работы (20 мин)"
    Тебе пишут: «ночью упал сервис, что произошло?». Покажи порядок на своём `hello`: `systemctl status hello`, `journalctl -u hello -n 50 --no-pager`, `journalctl -u hello -p err --since yesterday`. Допиши в `notes/linux.md` (ветка и PR) раздел «Сервис упал»: три команды и что ты хочешь узнать каждой (состояние, последние строки, ошибки за сутки). Ожидаемый результат: три строки «команда — что ищем».

## Квиз

<div class="dp-quiz" data-quiz="m1-06"></div>

## На собеседовании

??? question "Опишите процесс загрузки Linux."
    **Хороший ответ.** Прошивка (UEFI или BIOS) находит загрузчик (GRUB). Загрузчик грузит ядро и initramfs — временную корневую ФС с драйверами, чтобы смонтировать настоящий корень. Ядро инициализирует железо и запускает первый процесс, сейчас это systemd (PID 1). systemd по зависимостям доводит систему до target по умолчанию: `multi-user.target` или `graphical.target`.

??? question "Чем в systemd отличаются Type=simple, forking и notify?"
    **Хороший ответ.** `simple` — главный процесс тот, что указан в `ExecStart`, и сервис считается запущенным сразу. `forking` — программа сама уходит в фон (родитель завершается), systemd следит за потомком, часто через `PIDFile=`. `notify` — сервис сам сообщает «готов» через `sd_notify(READY=1)`, и зависимые юниты стартуют только после этого. Ещё есть `oneshot` для разовых задач и `exec`.

??? question "Что такое уровень запуска (runlevel) и как узнать текущий?"
    **Хороший ответ.** В SysV init это номер режима: 3 — многопользовательский без GUI, 5 — с GUI. В systemd им соответствуют targets: `multi-user.target` и `graphical.target`. Текущий по умолчанию — `systemctl get-default`, сменить — `systemctl isolate`. Для совместимости работает команда `runlevel`.

??? question "Вы настроили сервис, а он не запустился после перезагрузки. Что проверите?"
    **Хороший ответ.** `systemctl is-enabled` — включён ли автозапуск (`enable` и правильный `WantedBy=`). `systemctl status` и `journalctl -u имя -b` — ошибки этой загрузки. Порядок и зависимости (`After=network-online.target`, если нужна сеть). Права и пути, пользователь `User=`. Не занят ли порт (`ss -ltnp`).

??? question "Как посмотреть логи сервиса за последний час только с ошибками?"
    **Хороший ответ.** `journalctl -u имя --since "1 hour ago" -p err`. Флаг `-f` — следить, `-b` — с текущей загрузки, `-k` — ядро, `-o json` — для парсинга.

??? question "cron или systemd timer?"
    **Хороший ответ.** cron прост и есть везде. Таймеры systemd дают логи в journald, зависимости, `Persistent=true` (догнать пропущенный запуск), ограничение ресурсов и защиту от параллельного запуска, потому что это обычный сервис. На современных серверах для важных задач лучше таймеры.

<div class="dp-done" data-id="m1-06"></div>

**Источники:** `man systemd.service`, `man systemd.unit`, `man systemd.timer`, `man journalctl`, `man bootup`, [WSL: systemd](https://learn.microsoft.com/ru-ru/windows/wsl/systemd).

<div class="dp-lesson-nav" markdown>
[← Урок 5](05-processy-i-signaly.md){ .md-button }
[Урок 7 →](07-diski-i-pakety.md){ .md-button .md-button--primary }
</div>
