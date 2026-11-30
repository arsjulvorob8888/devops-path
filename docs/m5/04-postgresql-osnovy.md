# 4. PostgreSQL: установка, psql, роли и права

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">🎮 игра «Угадай команду psql/SQL» · +30 XP</span> <span class="dp-chip">🎤 вопросы: создать пользователя и дать права, список баз в psql, схема vs база, LEFT vs RIGHT JOIN</span>

## Термин

- **PostgreSQL** — самая популярная open-source реляционная СУБД. В России на ней построены Postgres Pro (российская сборка в реестре отечественного ПО) и управляемые базы облаков, например Managed PostgreSQL в Cloud.ru. DevOps-инженер не пишет сложный SQL, но обязан уметь поставить базу, завести пользователей, сделать бэкап и понять, почему она тормозит.
- **Кластер** — один запущенный сервер PostgreSQL с набором баз. В Debian/Ubuntu: конфиг в `/etc/postgresql/<версия>/main/`, данные в `/var/lib/postgresql/<версия>/main/`, порт 5432.
- **Иерархия**: кластер → **база данных** → **схема** (по умолчанию `public`) → таблицы. Между базами запросы не ходят, между схемами одной базы — ходят (`shop.orders`, `audit.log`).
- **Роль** — и пользователь, и группа сразу. `LOGIN` даёт право входа. Права выдаются `GRANT` на базу (`CONNECT`), схему (`USAGE`, `CREATE`) и таблицы (`SELECT`, `INSERT`…). **Владелец** объекта может с ним всё.
- **psql** — консольный клиент. Метакоманды начинаются с `\`: `\l` (базы), `\c` (подключиться), `\dt` (таблицы), `\du` (роли), `\d таблица`, `\q`.
- **Суперпользователь `postgres`**. Локально в Debian/Ubuntu вход по `peer`: системный пользователь `postgres` = роль `postgres`, поэтому `sudo -u postgres psql`.

!!! example "Аналогия"
    Кластер — здание архива, база — отдельный зал, схема — стеллаж, таблица — папка. Роль — пропуск: в какой зал пускают (`CONNECT`), к каким стеллажам подходить (`USAGE`) и можно ли только читать папки (`SELECT`) или ещё и дописывать.

## Схема

```mermaid
flowchart TB
  K["Кластер :5432"] --> DB1[("База shop<br/>владелец shop_app")]
  K --> DB2[("База postgres")]
  DB1 --> S1["схема public"] --> T1["orders"]
  R1(["роль shop_app<br/>LOGIN, владелец"]) -.-> DB1
  R2(["роль shop_ro<br/>CONNECT + SELECT"]) -.->|только чтение| T1
```

## Практика (5 ч)

```bash
sudo apt install -y postgresql          # Ubuntu 24.04 → 16, Debian 13 → 17
sudo systemctl status postgresql        # в WSL без systemd: sudo service postgresql start
sudo -u postgres psql -c "select version();"
```

Роли, база и выдача прав:

```bash
sudo -u postgres psql <<'SQL'
CREATE ROLE shop_app LOGIN PASSWORD 'change-me';
CREATE DATABASE shop OWNER shop_app;
CREATE ROLE shop_ro LOGIN PASSWORD 'change-me-too';
SQL
```

Пароли здесь учебные. В реальных проектах — генерировать (`openssl rand -base64 24`) и хранить в секретах (M12), а не в истории shell.

```bash
psql -h 127.0.0.1 -U shop_app shop      # вход по паролю через TCP (scram-sha-256)
```

```sql
CREATE TABLE orders (
  id         bigserial PRIMARY KEY,
  customer   text NOT NULL,
  amount     numeric(10,2) NOT NULL,
  created_at timestamptz DEFAULT now()
);
INSERT INTO orders (customer, amount)
SELECT 'user' || (g % 1000), (random() * 5000)::numeric(10,2) FROM generate_series(1, 200000) g;

SELECT customer, count(*), sum(amount) FROM orders
GROUP BY customer ORDER BY sum(amount) DESC LIMIT 3;

GRANT CONNECT ON DATABASE shop TO shop_ro;
GRANT USAGE ON SCHEMA public TO shop_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO shop_ro;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO shop_ro;  -- и для будущих таблиц
\du
\dt
\q
```

```bash
PGPASSWORD=change-me-too psql -h 127.0.0.1 -U shop_ro shop -c "select count(*) from orders"   # 200000
PGPASSWORD=change-me-too psql -h 127.0.0.1 -U shop_ro shop -c "delete from orders"            # ERROR: permission denied
```

Минимум SQL для собеседования: `SELECT … WHERE … ORDER BY … LIMIT`, `GROUP BY` с `count`/`sum`, `INSERT`, `UPDATE`, `DELETE` и `JOIN`. `INNER JOIN` — только совпавшие строки. `LEFT JOIN` — все строки левой таблицы плюс совпадения справа (иначе NULL), `RIGHT JOIN` — наоборот.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="psql"></div>

!!! warning "Частые ошибки"
    - **Приложение работает от `postgres`.** Одна SQL-инъекция — и у злоумышленника права суперпользователя. Каждому приложению — своя роль с минимумом прав.
    - **`GRANT SELECT ON ALL TABLES` выдан, а новая таблица недоступна.** Он действует только на существующие таблицы, для будущих нужен `ALTER DEFAULT PRIVILEGES`.
    - **Забыли `USAGE` на схему.** Права на таблицу есть, а «permission denied for schema public».
    - **Пароль в команде.** `PGPASSWORD=… psql` попадает в историю shell. Используйте `~/.pgpass` с правами 600.

## Квиз

<div class="dp-quiz" data-quiz="m5-04"></div>

## На собеседовании

??? question "Как создать пользователя и предоставить ему права?"
    **Хороший ответ.** `CREATE ROLE app LOGIN PASSWORD '…';` (или `CREATE USER`). Дальше — по принципу наименьших привилегий: `GRANT CONNECT ON DATABASE`, `GRANT USAGE ON SCHEMA`, `GRANT SELECT, INSERT, UPDATE ON таблицы` и `ALTER DEFAULT PRIVILEGES` для будущих. Часто права выдают групповой роли (`app_rw`, `app_ro`), а пользователей включают в неё через `GRANT app_ro TO alice`. Плюс правило в `pg_hba.conf`, откуда этой роли можно подключаться.

??? question "Какой командой в psql вывести список баз?"
    **Хороший ответ.** `\l` (или `\l+` с размерами). Ещё: `\c база` — подключиться, `\dt` — таблицы, `\du` — роли, `\d таблица` — структура, `\x` — вертикальный вывод, `\timing` — время запроса. То же через SQL: `SELECT datname FROM pg_database;`.

??? question "В чём отличие схемы от базы данных в PostgreSQL?"
    **Хороший ответ.** База — изолированный набор объектов, подключение идёт к одной базе, и запрос не может напрямую обратиться к другой. Схема — пространство имён внутри базы: таблицы разных схем можно соединять в одном запросе. Схемы удобны, чтобы разделить модули или права в одной базе, базы — чтобы изолировать приложения.

??? question "В чём разница между LEFT и RIGHT JOIN?"
    **Хороший ответ.** `LEFT JOIN` возвращает все строки левой таблицы и совпавшие из правой, для несовпавших справа — NULL. `RIGHT JOIN` — то же для правой таблицы. `A LEFT JOIN B` = `B RIGHT JOIN A`; на практике почти всегда пишут LEFT. Пример: все клиенты и их заказы, включая клиентов без заказов.

<div class="dp-done" data-id="m5-04"></div>

**Источники:** [PostgreSQL: CREATE ROLE](https://www.postgresql.org/docs/current/sql-createrole.html), [GRANT](https://www.postgresql.org/docs/current/sql-grant.html), [ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html), [Схемы](https://www.postgresql.org/docs/current/ddl-schemas.html), [psql](https://www.postgresql.org/docs/current/app-psql.html), [Postgres Pro: документация на русском](https://postgrespro.ru/docs/postgresql/17/), [Cloud.ru: Managed PostgreSQL](https://cloud.ru/docs/paas-postgresql/ug/index).
