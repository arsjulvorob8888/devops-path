# 7. Квест-инцидент «Бэкап, которого не было»

<span class="dp-chip">⏱ 2 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

!!! danger "09:40. Пишет бухгалтер"
    «Мне срочно нужен вчерашний отчёт из бэкапа!» Вы открываете папку `backups` и видите, что свежих архивов нет. При этом в cron-логе каждую ночь написано `Backup OK`. Скрипт врал неделю. Задача: найти все причины и починить `backup.sh` так, чтобы `quest-check` показал все ✅.

## Подготовка (2 мин)

Скопируйте блок целиком в терминал WSL2. Всё создаётся только в `~/quest-m2`, sudo не нужен.

```bash
mkdir -p ~/quest-m2/"My Data" ~/quest-m2/backups ~/quest-m2/bin
echo "квартальный отчёт" > ~/quest-m2/"My Data"/report.txt
echo "id,amount" > ~/quest-m2/"My Data"/sales.csv
touch -d '10 days ago' ~/quest-m2/backups/backup-old-1.tar.gz
touch -d '9 days ago'  ~/quest-m2/backups/backup-old-2.tar.gz
touch -d '3 days ago'  ~/quest-m2/backups/backup-recent.tar.gz
cat > ~/quest-m2/bin/backup.sh <<'SH'
#!/bin/bash
SRC=$HOME/quest-m2/My Data
DEST=$HOME/quest-m2/backups
tar -czf $DEST/backup-$(date +%F).tar.gz $SRC
find $DEST -name "*.tar.gz" -mtime +7 -delete
echo "Backup OK"
SH
chmod +x ~/quest-m2/bin/backup.sh
cat > ~/quest-m2/bin/quest-check <<'SH'
#!/usr/bin/env bash
# Проверка квеста M2. Скрипт не трогает ничего за пределами ~/quest-m2.
Q="$HOME/quest-m2"; B="$Q/bin/backup.sh"; fail=0
pass() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
touch -d '10 days ago' "$Q/backups/backup-old-check.tar.gz"
touch -d '3 days ago' "$Q/backups/backup-recent.tar.gz"
rm -f "$Q/backups/backup-$(date +%F).tar.gz"
if "$B" >/dev/null 2>&1; then pass "backup.sh завершился с кодом 0"; else bad "backup.sh упал с кодом $?"; fi
A="$Q/backups/backup-$(date +%F).tar.gz"
if [ -s "$A" ] && tar -tzf "$A" 2>/dev/null | grep -q 'My Data/report.txt'; then pass "архив за сегодня содержит My Data/report.txt"; else bad "нет архива за сегодня с My Data/report.txt"; fi
if [ ! -e "$Q/backups/backup-old-check.tar.gz" ] && [ -e "$Q/backups/backup-recent.tar.gz" ]; then pass "ротация: старше 7 дней удалены, свежие на месте"; else bad "ротация работает неправильно"; fi
out=$("$B" "$Q/нет-такой-папки" 2>&1); code=$?
if [ "$code" -ne 0 ] && ! grep -q "Backup OK" <<<"$out"; then pass "при ошибке скрипт падает с ненулевым кодом и не пишет Backup OK"; else bad "при несуществующей папке скрипт делает вид, что всё хорошо (код $code)"; fi
if command -v shellcheck >/dev/null; then shellcheck "$B" >/dev/null && pass "shellcheck без предупреждений" || bad "shellcheck нашёл проблемы: shellcheck $B"; else echo "ℹ️ shellcheck не установлен: sudo apt install shellcheck"; fi
[ "$fail" -eq 0 ] && echo "🏆 Квест пройден!" || echo "Есть что чинить."
exit "$fail"
SH
chmod +x ~/quest-m2/bin/quest-check
echo "Готово: ~/quest-m2. Запустите ~/quest-m2/bin/backup.sh, затем ~/quest-m2/bin/quest-check"
```

Запустите скрипт и посмотрите внимательно на вывод:

```bash
~/quest-m2/bin/backup.sh; echo "код: $?"
~/quest-m2/bin/quest-check
```

## Требования к починенному скрипту

1. Архивирует папку `~/quest-m2/My Data` (с пробелом в имени!) в `~/quest-m2/backups/backup-ГГГГ-ММ-ДД.tar.gz`.
2. Принимает путь к источнику первым аргументом, по умолчанию — `My Data`.
3. Удаляет архивы старше 7 дней и не трогает свежие.
4. При любой ошибке завершается с ненулевым кодом и **не** пишет `Backup OK`.
5. Проходит `shellcheck` без замечаний (`sudo apt install shellcheck`).

## Подсказки

??? tip "Подсказка 1: что значит «Data: command not found»?"
    Посмотрите на строку `SRC=$HOME/quest-m2/My Data`. Как bash понял пробел? Вспомните урок 1: `VAR=значение команда` — это запуск команды с временной переменной.

??? tip "Подсказка 2: почему код 0, если tar упал?"
    Чей код возврата у скрипта? Последней команды, то есть `echo`. Какой режим из урока 1 остановил бы скрипт на первой ошибке?

??? tip "Подсказка 3: как архивировать без длинного пути внутри архива?"
    `tar -C "каталог-родитель" -czf архив "имя-папки"`. Пригодятся `dirname` и `basename` или подстановки `${SRC%/*}` и `${SRC##*/}` из урока 2.

??? success "Разбор (откройте после попытки)"
    Корневые причины:

    1. **Нет кавычек при присваивании.** `SRC=$HOME/quest-m2/My Data` запускает команду `Data` с временной переменной `SRC`. Команды нет, поэтому SRC остаётся пустой.
    2. **Пустой `$SRC` у `tar`.** tar отказывается создавать пустой архив, но ошибку никто не проверяет.
    3. **Нет строгого режима.** Скрипт продолжает работу после ошибки, а последний `echo` возвращает 0, и cron видит успех.
    4. **Нет проверки входа.** Отсутствующая папка не отличается от настоящей.
    5. **Кавычки и `$(…)` без кавычек** — замечания `shellcheck` SC2086 и SC2046.

    Исправленная версия:

    ```bash
    #!/usr/bin/env bash
    set -euo pipefail
    SRC="${1:-$HOME/quest-m2/My Data}"
    DEST="$HOME/quest-m2/backups"
    [[ -d "$SRC" ]] || { echo "Нет папки: $SRC" >&2; exit 1; }
    ARCHIVE="$DEST/backup-$(date +%F).tar.gz"
    tar -czf "$ARCHIVE" -C "$(dirname "$SRC")" "$(basename "$SRC")"
    find "$DEST" -name "*.tar.gz" -mtime +7 -delete
    echo "Backup OK: $ARCHIVE"
    ```

    Почему бэкап «врал»: мониторили слово `Backup OK`, а не результат. Правильная проверка — свежесть и размер архива (`find backups -mmin -1500 -size +1k`) и **пробное восстановление**. Бэкап, из которого ни разу не восстанавливали, бэкапом не считается.

<div class="dp-done" data-id="m2-quest" data-xp="100" data-label="Квест «Бэкап, которого не было» пройден"></div>

## Постмортем (20 мин)

Запишите `notes/postmortem-m2.md` по шаблону из [квеста M1](../m1/09-kvest-incident.md#постмортем-30-мин): что произошло, влияние (сколько дней без бэкапов), таймлайн, корневые причины, действия. Действия, например: `set -euo pipefail` во всех скриптах, `shellcheck` в CI, алерт по возрасту последнего архива, ежемесячное тестовое восстановление.

## Уборка

```bash
rm -rf ~/quest-m2
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m2-07"></div>

## На собеседовании

??? question "Скрипт в cron пишет «успешно», но результата нет. Как будете разбираться?"
    **Хороший ответ.** Запустить скрипт вручную от того же пользователя и с тем же окружением (`env -i`, полный `PATH`), с `bash -x`. Проверить код возврата, stderr и лог cron (`grep CRON /var/log/syslog` или `journalctl -u cron`). Типичные причины: другой `PATH` и рабочий каталог, нет строгого режима, ошибка проглочена, нет прав. Затем исправить и добавить мониторинг результата, а не сообщения.

??? question "Как проверить, что бэкапы рабочие?"
    **Хороший ответ.** Регулярно восстанавливать на отдельный стенд и проверять данные. Мониторить возраст и размер последнего бэкапа, а не текст лога. Хранить копии по правилу 3-2-1: 3 копии, 2 типа носителей, 1 вне площадки. Знать свои RPO и RTO: сколько данных можно потерять и как быстро нужно восстановиться.

??? question "Вы запускаете скрипт и хотите видеть вывод на экране и одновременно сохранить его в файл. Как?"
    **Хороший ответ.** `./script.sh 2>&1 | tee run.log`. `tee -a` дописывает в файл. Внутри скрипта для всего вывода: `exec > >(tee -a run.log) 2>&1`. Код возврата скрипта при этом сохраняют через `set -o pipefail` или `${PIPESTATUS[0]}`.

<div class="dp-done" data-id="m2-07"></div>

**Источники:** `man tar`, `man find` (`-mtime`, `-delete`), `man bash`, [ShellCheck SC2086](https://www.shellcheck.net/wiki/SC2086), [SC2046](https://www.shellcheck.net/wiki/SC2046).
