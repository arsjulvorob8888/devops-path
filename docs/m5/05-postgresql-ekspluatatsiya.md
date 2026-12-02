# 5. PostgreSQL в эксплуатации: доступ, бэкапы, индексы

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: бэкап, custom-формат дампа, WAL, VACUUM, аналитика на основной базе</span>

## Термин

- **pg_hba.conf** — кто, откуда, к какой базе и каким методом может подключиться. Строки читаются сверху вниз, срабатывает первая подходящая. Методы: `peer` (локально по имени системного пользователя), `scram-sha-256` (пароль), `reject`. После правки — `SELECT pg_reload_conf();` или `systemctl reload postgresql`.
- **listen_addresses** в `postgresql.conf` — на каких адресах слушать. По умолчанию `localhost`; для доступа из сети — внутренний IP, а не `*` на публичном интерфейсе.
- **Логический бэкап** — `pg_dump` одной базы: plain SQL (`-Fp`) или **custom-формат** (`-Fc`): сжатый, восстанавливается `pg_restore` выборочно и параллельно (`-j`). Роли и настройки кластера сохраняет `pg_dumpall --globals-only`.
- **Физический бэкап** — копия файлов кластера (`pg_basebackup`) плюс архив **WAL**. **WAL** (Write-Ahead Log) — журнал предзаписи: каждое изменение сначала пишется в журнал, потом в файлы данных. Это даёт восстановление после сбоя, репликацию и восстановление на момент времени (PITR).
- **MVCC и VACUUM**: `UPDATE` и `DELETE` не стирают строку сразу, а оставляют «мёртвую» версию для параллельных транзакций. `VACUUM` (обычно autovacuum) освобождает место для повторного использования, `ANALYZE` обновляет статистику для планировщика.
- **Индекс** (по умолчанию B-tree) ускоряет поиск, но замедляет запись и занимает место. `EXPLAIN` показывает план запроса, `EXPLAIN ANALYZE` ещё и выполняет его с реальным временем.

!!! example "Аналогия"
    WAL — черновик бухгалтера: сначала запись в журнал операций, потом перенос в книги. Пропал свет — по журналу восстановили всё. Индекс — алфавитный указатель в конце книги: искать быстро, но при каждой новой главе указатель надо обновлять.

## Схема

```mermaid
flowchart LR
  APP["Приложение"] -->|"pg_hba: host shop shop_app 10.0.1.0/24 scram-sha-256"| PG[("PostgreSQL")]
  PG --> WAL["WAL"] --> ARCH["архив WAL"]
  PG -->|"pg_dump -Fc (ночью, cron)"| D["shop-2026-12-01.dump"] --> S3["Object Storage / другой сервер"]
  D -.->|"pg_restore в тестовую базу (проверка!)"| T[("shop_restore")]
```

## Практика (4 ч)

### Доступ

```bash
sudo -u postgres psql -tAc "show hba_file"
sudo grep -v '^#' /etc/postgresql/*/main/pg_hba.conf | grep -v '^$'
```

Пример правила для приложения из подсети `10.0.1.0/24` (на ВМ, локально не нужно):

```text
# TYPE  DATABASE  USER      ADDRESS        METHOD
host    shop      shop_app  10.0.1.0/24    scram-sha-256
```

### Бэкап и восстановление

```bash
export PGHOST=127.0.0.1 PGUSER=shop_app
pg_dump -Fc -f ~/shop.dump shop && ls -lh ~/shop.dump
sudo -u postgres createdb -O shop_app shop_restore
pg_restore -d shop_restore ~/shop.dump
psql shop_restore -tAc "select count(*) from orders"     # 200000 — бэкап рабочий
```

Скрипт ночного бэкапа с ротацией (как в M2 с `rotate.sh`). Пароль берётся из `~/.pgpass`:

```bash
echo "127.0.0.1:5432:shop:shop_app:change-me" > ~/.pgpass && chmod 600 ~/.pgpass
mkdir -p ~/projects/DevOps-MyPath/scripts && cat > ~/projects/DevOps-MyPath/scripts/pg_backup.sh <<'SH'
#!/usr/bin/env bash
# Дамп базы в custom-формате, хранить KEEP последних. Пример: pg_backup.sh shop /var/backups/pg 7
set -euo pipefail
DB="${1:?база}"; DIR="${2:-$HOME/backups}"; KEEP="${3:-7}"
mkdir -p "$DIR"
FILE="$DIR/$DB-$(date +%F-%H%M).dump"
pg_dump -h 127.0.0.1 -U shop_app -Fc -f "$FILE.tmp" "$DB" && mv "$FILE.tmp" "$FILE"
pg_restore --list "$FILE" >/dev/null          # файл читается
ls -1t "$DIR"/"$DB"-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm --
echo "OK $FILE"
SH
chmod +x ~/projects/DevOps-MyPath/scripts/pg_backup.sh && ~/projects/DevOps-MyPath/scripts/pg_backup.sh shop
# в cron (M2): 30 2 * * * $HOME/projects/DevOps-MyPath/scripts/pg_backup.sh shop >> $HOME/backups/pg.log 2>&1
```

### Почему запрос медленный

```sql
\c shop
EXPLAIN SELECT * FROM orders WHERE customer = 'user42';   -- Seq Scan: читает всю таблицу
CREATE INDEX orders_customer_idx ON orders (customer);
EXPLAIN ANALYZE SELECT * FROM orders WHERE customer = 'user42';  -- Bitmap Index Scan
SELECT relname, n_live_tup, n_dead_tup, last_autovacuum FROM pg_stat_user_tables;
SELECT pid, state, now() - query_start AS dur, left(query, 60) FROM pg_stat_activity WHERE state <> 'idle';
```

Последний запрос — ответ на вопрос «как проверить, какие задачи запущены»: долгие запросы видны по `dur`. Завершить: `SELECT pg_cancel_backend(pid);` (мягко) или `pg_terminate_backend(pid)`.

### В облаке

В Cloud.ru есть **Managed PostgreSQL**: бэкапы, обновления и реплики делает провайдер, а кластер доступен только по внутреннему IP из той же VPC. Мы создадим его через Terraform в M8. Сейчас не создавайте — это платный сервис.

!!! warning "Частые ошибки"
    - **Бэкап, который ни разу не восстанавливали.** Это не бэкап, а надежда. Восстановление в тестовую базу — часть процесса.
    - **Дамп лежит на том же диске**, что и база. Диск умер — нет ни базы, ни дампа. Копируйте в другое место (Object Storage, другой сервер).
    - **`host all all 0.0.0.0/0 trust`** «чтобы заработало». Это вход без пароля для всего интернета.
    - **Отключили autovacuum** из-за нагрузки. Таблицы раздуваются, запросы замедляются, а в пределе — риск wraparound счётчика транзакций.
    - **Аналитика на основной базе.** Тяжёлые отчёты мешают транзакциям. Для них — реплика или отдельное хранилище.

## Квиз

<div class="dp-quiz" data-quiz="m5-05"></div>

## На собеседовании

??? question "Как вы делаете бэкап PostgreSQL?"
    **Хороший ответ.** Два уровня. Логический: `pg_dump -Fc` нужных баз и `pg_dumpall --globals-only` для ролей по расписанию, с ротацией и копированием в другое место. Физический: `pg_basebackup` плюс непрерывный архив WAL (часто через pgBackRest или WAL-G) — для восстановления на момент времени. Обязательно — регулярная проверка восстановления и мониторинг, что бэкап свежий. В управляемых базах бэкапы делает провайдер, но их восстановление всё равно надо проверять.

??? question "Что такое кастомный формат в дампах PostgreSQL?"
    **Хороший ответ.** `pg_dump -Fc`: сжатый архив, который восстанавливается `pg_restore`. Можно восстановить выборочно (одну таблицу, только схему), поменять порядок, восстанавливать параллельно (`-j`), посмотреть содержимое `pg_restore --list`. Plain SQL (`-Fp`) проще читать глазами, но он восстанавливается только целиком через psql.

??? question "Что такое WAL в PostgreSQL?"
    **Хороший ответ.** Write-Ahead Log — журнал, куда каждое изменение записывается до того, как попадёт в файлы данных. После сбоя PostgreSQL проигрывает WAL с последней контрольной точки. На WAL построены потоковая репликация и PITR: базовый бэкап плюс архив WAL позволяют восстановить состояние на любой момент.

??? question "Что такое VACUUM в PostgreSQL?"
    **Хороший ответ.** Из-за MVCC старые версии строк остаются после UPDATE/DELETE. VACUUM помечает их место как свободное для повторного использования и обновляет карту видимости, `VACUUM ANALYZE` ещё и статистику. Обычно работает autovacuum. `VACUUM FULL` переписывает таблицу целиком и возвращает место ОС, но блокирует таблицу эксклюзивно.

??? question "Почему аналитические запросы не стоит гонять на основной транзакционной базе?"
    **Хороший ответ.** Долгие тяжёлые запросы съедают CPU, память и диск, вытесняют горячие данные из кэша и мешают VACUUM чистить мёртвые строки, пока открыта их транзакция. Страдают пользователи. Аналитику выносят на реплику, в отдельное хранилище (ClickHouse) или выполняют в окна низкой нагрузки.

<div class="dp-done" data-id="m5-05"></div>

**Источники:** [pg_hba.conf](https://www.postgresql.org/docs/current/auth-pg-hba-conf.html), [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html), [Резервное копирование](https://www.postgresql.org/docs/current/backup.html), [WAL](https://www.postgresql.org/docs/current/wal-intro.html), [Routine Vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html), [EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html), [Cloud.ru: Managed PostgreSQL](https://cloud.ru/docs/paas-postgresql/ug/index).
