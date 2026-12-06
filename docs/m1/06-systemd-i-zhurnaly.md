# 6. systemd и журналы

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">🎤 вопросы: загрузка, unit, Type=, runlevel/target, journalctl, cron</span>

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

## Практика (3 ч)

В WSL2 systemd обычно уже включён. Проверьте:

```bash
ps -p 1 -o comm=          # должно быть systemd
```

Если там `init`, добавьте в `/etc/wsl.conf` строки `[boot]` и `systemd=true`, затем в PowerShell выполните `wsl --shutdown` и откройте Ubuntu заново.

```bash
systemctl list-units --type=service --state=running | head
systemctl status ssh || systemctl status cron
systemctl get-default                      # текущий target (≈ runlevel)
systemd-analyze blame | head               # что дольше всего грузилось
```

Свой сервис:

```bash
sudo tee /usr/local/bin/hello.sh >/dev/null <<'SH'
#!/usr/bin/env bash
while true; do echo "hello from $(hostname) at $(date +%T)"; sleep 5; done
SH
sudo chmod +x /usr/local/bin/hello.sh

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

sudo systemctl daemon-reload               # перечитать unit-файлы
sudo systemctl enable --now hello          # включить в автозапуск и запустить
systemctl status hello
journalctl -u hello -f                     # Ctrl+C — выход
sudo kill -9 $(systemctl show -p MainPID --value hello)   # «уроним»
systemctl status hello                     # systemd перезапустил через 3 с
journalctl -u hello --since "10 min ago" -p info
sudo systemctl disable --now hello && sudo rm /etc/systemd/system/hello.service /usr/local/bin/hello.sh && sudo systemctl daemon-reload
```

Задание со звёздочкой: сделайте `hello.timer`, который раз в минуту запускает `oneshot`-сервис. Сравните с `crontab -e`.

### Доп. практика (после основной)

Порядок: урок → своя практика в WSL → одна лаба LabEx → квиз. Вход делаешь сам, берём только бесплатное (на странице лабы — Free Lab; замок или Pro — пропусти). Главы ChaiCode Labs по этой теме платные, их не берём.

- **LabEx, курс «Linux Commands Practice Online»** — [labex.io/courses/linux-basic-commands-practice-online](https://labex.io/courses/linux-basic-commands-practice-online): выбери одну бесплатную лабу по команде из этого урока. Общий каталог — [labex.io/learn](https://labex.io/learn).

!!! warning "Частые ошибки"
    - **Забыли `daemon-reload`** после правки unit-файла. systemd работает со старой версией.
    - **`Type=forking` для программы, которая не форкается.** systemd ждёт и падает по таймауту. Для обычной программы подходит `simple` или `exec`.
    - **Сервис от root «для простоты».** Указывайте `User=` и минимум прав. Дополнительная защита: `ProtectSystem=`, `NoNewPrivileges=` (M12).
    - **Искать логи только в `/var/log`.** У systemd-сервисов они в `journalctl -u имя`.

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
