# 3. Bash в бою: аргументы, trap, расписание

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: сигналы в скрипте, идемпотентность, cron vs timer, sed и YAML</span>

## Термин

- **`getopts`** — встроенный разбор коротких опций (`-n 5 -v`). Длинные опции (`--name`) он не понимает: их разбирают через `case` в цикле `while`.
- **`trap 'команды' СИГНАЛЫ`** — что выполнить при сигнале или событии. Псевдосигнал `EXIT` срабатывает при любом выходе из скрипта, поэтому в нём удобно убирать временные файлы. `ERR` срабатывает, когда команда вернула ошибку.
- **`mktemp`** создаёт временный файл или каталог (`-d`) с уникальным именем.
- **Идемпотентность** — повторный запуск даёт тот же результат и ничего не ломает: `mkdir -p`, `ln -sf`, «добавить строку, только если её нет».
- **`flock`** (util-linux) — блокировка, чтобы две копии скрипта не работали одновременно.
- **cron** — классический планировщик: строка `мин час день месяц день_недели команда`. **systemd timer** — современная альтернатива: юнит `.timer` запускает `.service`, вывод попадает в `journalctl`, а с `Persistent=true` пропущенный запуск выполнится после включения машины.

!!! example "Аналогия"
    `trap … EXIT` — правило «уходя, гасите свет»: как бы вы ни вышли из комнаты (дверь, окно, пожарная лестница), свет погаснет. `flock` — табличка «занято» на двери переговорки. Идемпотентный скрипт — лифт: сколько раз ни нажимай кнопку «5», приедешь на пятый этаж, а не на двадцать пятый.

## Зачем

Скрипты в проде запускаются по расписанию, без человека рядом. Они обязаны принимать параметры, не оставлять мусор, не запускаться дважды и быть безопасными при повторном запуске. Ровно это проверяют вопросы «как сделать скрипт идемпотентным» и «как обработать сигнал».

## Схема: жизнь скрипта под cron/timer

```mermaid
sequenceDiagram
  participant T as cron / systemd timer
  participant S as backup.sh
  participant L as flock
  T->>S: запуск 03:00
  S->>L: flock -n /run/lock/backup.lock
  alt уже работает копия
    L-->>S: занято → exit 0
  else свободно
    S->>S: mktemp -d, trap 'rm -rf $TMP' EXIT
    S->>S: работа…
    S-->>T: exit 0, trap убрал $TMP
  end
```

## Практика (3 ч)

```bash title="~/m2/rotate.sh — удаляет старые файлы, безопасно"
#!/usr/bin/env bash
set -euo pipefail

DAYS=7; DRY=0
usage() { echo "Использование: $0 [-d ДНЕЙ] [-n] КАТАЛОГ" >&2; exit 2; }
while getopts ":d:nh" opt; do
  case "$opt" in
    d) DAYS="$OPTARG" ;;
    n) DRY=1 ;;
    h|*) usage ;;
  esac
done
shift $((OPTIND - 1))
[[ $# -eq 1 ]] || usage
DIR="$1"
[[ -d "$DIR" ]] || { echo "Нет каталога: $DIR" >&2; exit 1; }
[[ "$DAYS" =~ ^[0-9]+$ ]] || { echo "-d ждёт число" >&2; exit 2; }

exec 9>"/tmp/rotate.lock"                  # дескриптор 9 — для блокировки
flock -n 9 || { echo "Уже запущен"; exit 0; }

TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT # уборка при любом выходе
trap 'echo "Прервано" >&2; exit 130' INT TERM

find "$DIR" -type f -mtime +"$DAYS" -print > "$TMP"
echo "Найдено старше $DAYS дн.: $(wc -l < "$TMP")"
if (( DRY )); then cat "$TMP"; else xargs -r -d '\n' rm -f -- < "$TMP"; fi
```

```bash
mkdir -p /tmp/logs && touch -d '10 days ago' /tmp/logs/old.log && touch /tmp/logs/new.log
./rotate.sh -n /tmp/logs      # сухой прогон: покажет old.log
./rotate.sh -d 7 /tmp/logs    # удалит old.log, new.log останется
./rotate.sh -d abc /tmp/logs; echo $?   # 2 — неверный аргумент
```

### Расписание: cron и systemd timer

```bash
crontab -e
# каждый день в 03:00; cron даёт минимальный PATH, поэтому пути полные, а вывод — в лог
0 3 * * * /home/USER/m2/rotate.sh -d 7 /tmp/logs >> /tmp/rotate.log 2>&1
```

```ini title="/etc/systemd/system/rotate.service"
[Unit]
Description=Ротация учебных логов

[Service]
Type=oneshot
ExecStart=/home/USER/m2/rotate.sh -d 7 /tmp/logs
```

```ini title="/etc/systemd/system/rotate.timer"
[Unit]
Description=Ротация каждый день в 03:00

[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now rotate.timer
systemctl list-timers rotate.timer       # когда следующий запуск
sudo systemctl start rotate.service      # запустить прямо сейчас
journalctl -u rotate.service -n 20       # вывод скрипта
# уборка: sudo systemctl disable --now rotate.timer && sudo rm /etc/systemd/system/rotate.{service,timer} && sudo systemctl daemon-reload
```

!!! warning "Частые ошибки"
    - **«В терминале работает, в cron — нет».** У cron другой `PATH`, нет вашего `~/.bashrc`, а текущий каталог — домашний. Пишите полные пути и сохраняйте вывод в лог.
    - **`rm -rf $DIR/*` без проверок.** Если `DIR` пустая, получится `rm -rf /*`. Помогают `set -u`, `${DIR:?}` и проверка `[[ -d "$DIR" ]]`.
    - **Правка YAML и JSON через `sed`.** Ломается на отступах, кавычках и многострочных значениях. Используйте `yq` и `jq` или Python (урок 5).
    - **`kill -9` по своему скрипту.** SIGKILL нельзя перехватить, и `trap` не сработает. Останавливайте через SIGTERM.

## Квиз

<div class="dp-quiz" data-quiz="m2-03"></div>

## На собеседовании

??? question "Как перехватить сигнал в скрипте? Какие сигналы нельзя перехватить?"
    **Хороший ответ.** `trap 'обработчик' INT TERM HUP`, для уборки — `trap cleanup EXIT`. Нельзя перехватить SIGKILL (9) и SIGSTOP. `trap - INT` возвращает поведение по умолчанию, `trap '' INT` игнорирует сигнал. Если в контейнере entrypoint — shell-скрипт, он становится PID 1 и должен пробрасывать сигналы. Поэтому в конце пишут `exec приложение`, чтобы приложение заменило shell.

??? question "Как сделать скрипт идемпотентным?"
    **Хороший ответ.** Перед изменением проверять состояние: `mkdir -p`, `grep -q строка файл || echo строка >> файл`, `id user || useradd user`, `ln -sfn`. Писать во временный файл и атомарно делать `mv`, защищаться от параллельного запуска через `flock`. Проверка: второй запуск подряд ничего не меняет. В M9 это же свойство даёт Ansible (`changed=0`).

??? question "Чем отличаются cron и systemd timers?"
    **Хороший ответ.** Cron прост и есть везде, но у него минимальное окружение, логов нет (только почта или свой редирект), а пропущенные во время выключения запуски теряются. Timer запускает обычный service-юнит: вывод уходит в журнал, работают зависимости, лимиты ресурсов и `Persistent=true`, точность задаётся `AccuracySec`. Список всех таймеров — `systemctl list-timers`.

??? question "Почему править YAML в pipeline через sed — плохая идея?"
    **Хороший ответ.** `sed` работает со строками, а не со структурой. Он не понимает вложенность и отступы, может заменить совпадение не в том ключе и ломается на кавычках и многострочных значениях. Правильно — `yq` для YAML, `jq` для JSON, шаблонизатор (Helm, Jinja2) или параметры инструмента (`--set`, `-var`).

??? question "Что такое sed и для чего его применяют?"
    **Хороший ответ.** Потоковый редактор: читает текст построчно и применяет команды. Чаще всего замену: `sed 's/старое/новое/g' file`, на месте — `sed -i`. Также удаляет строки (`sed '/^#/d'`) и печатает диапазоны (`sed -n '10,20p'`). Подходит для простых текстовых правок конфигов и логов.

??? question "Как вы пишете скрипт? Опишите свой workflow."
    **Хороший ответ.** Формулирую, что должно быть на входе и выходе, проверяю команды руками. Затем пишу скрипт со строгим режимом, `usage`, проверкой аргументов и понятными сообщениями в stderr. Прогоняю `shellcheck` и проверяю на тестовых данных и в сухом режиме (`-n`). Кладу в Git, делаю ревью. Если скрипт перерос ~100 строк или нужен JSON и HTTP, переписываю на Python с тестами.

<div class="dp-done" data-id="m2-03"></div>

**Источники:** `help getopts`, `help trap`, `man flock`, `man mktemp`, `man 5 crontab`, [systemd.timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html), [systemd.time](https://www.freedesktop.org/software/systemd/man/latest/systemd.time.html).
