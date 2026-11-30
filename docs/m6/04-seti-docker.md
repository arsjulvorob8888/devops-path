# 4. Сети Docker

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: сетевые драйверы, как контейнеры находят друг друга, --add-host и extra_hosts</span>

## Термин

- **bridge** (по умолчанию) — виртуальный коммутатор на хосте (`docker0`), контейнеры получают адреса вроде `172.17.0.x` и выходят наружу через NAT (M3, урок 7). В **стандартной** сети `bridge` контейнеры **не** находят друг друга по имени.
- **Пользовательская bridge-сеть** (`docker network create backend`) — есть встроенный DNS: контейнеры обращаются друг к другу по имени или алиасу. Compose создаёт такую сеть для каждого проекта, поэтому `app` ходит в `db` по имени `db`.
- **host** — контейнер использует сетевой стек хоста без изоляции и без `-p`. **none** — без сети. **overlay** — сеть между несколькими хостами (Swarm). **macvlan** — контейнер с собственным MAC-адресом в физической сети.
- **Публикация порта** `-p 8080:80` слушает на всех интерфейсах хоста. `-p 127.0.0.1:8080:80` — только локально.
- **Docker и файрвол**: Docker сам пишет правила iptables для опубликованных портов, и они срабатывают **раньше** правил ufw. Порт, опубликованный на `0.0.0.0`, будет доступен снаружи, даже если ufw его «закрыл».
- **`--add-host` и `extra_hosts`** добавляют строку в `/etc/hosts` контейнера: первый — для `docker run`, второй — то же самое в compose.yaml.

!!! example "Аналогия"
    Стандартная сеть `bridge` — общий коридор, где у дверей только номера: зайти можно, если знаешь номер. Пользовательская сеть — коридор с табличками на дверях (DNS). Опубликованный порт — дверь на улицу, которую Docker прорубил сам, мимо охраны ufw.

## Схема

```mermaid
flowchart LR
  I["Интернет"] -->|"-p 0.0.0.0:8080:8080"| W
  subgraph BR["сеть frontend"]
    W["web (nginx)"]
  end
  subgraph BE["сеть backend (без публикации)"]
    A["app"] --> D[("db")]
  end
  W -->|"http://app:8000"| A
```

## Практика (4 ч)

```bash
docker network ls
# стандартная сеть: по имени не находит
docker run -d --rm --name a1 alpine:3.22 sleep 300
docker run --rm alpine:3.22 ping -c1 a1            # ping: bad address 'a1'
# пользовательская сеть: встроенный DNS
docker network create backend
docker run -d --rm --name a2 --network backend alpine:3.22 sleep 300
docker run --rm --network backend alpine:3.22 ping -c1 a2       # 64 bytes from 172.x.x.x
docker run --rm --network backend alpine:3.22 sh -c "getent hosts a2; grep nameserver /etc/resolv.conf"   # DNS Docker: 127.0.0.11
docker network inspect backend --format '{{range .Containers}}{{.Name}} {{.IPv4Address}} {{end}}'
docker rm -f a1 a2
```

Типичная ошибка «приложение слушает 127.0.0.1»:

```bash
docker run -d --name lo -p 8082:8000 python:3.12-slim python -m http.server 8000 --bind 127.0.0.1
curl -s http://127.0.0.1:8082/; echo "код curl: $?"     # 56: Connection reset — внутри контейнера слушают только loopback
docker rm -f lo
docker run -d --name lo -p 127.0.0.1:8082:8000 python:3.12-slim python -m http.server 8000 --bind 0.0.0.0
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8082/   # 200; наружу хоста порт не открыт
docker rm -f lo && docker network rm backend
```

`127.0.0.1` внутри контейнера — это сам контейнер, а не хост. Чтобы из контейнера достучаться до сервиса на хосте, используют `--add-host=host.docker.internal:host-gateway`.

!!! warning "Частые ошибки"
    - **Ждать, что ufw закроет опубликованный порт.** Публикуйте на `127.0.0.1` или ограничивайте доступ в цепочке `DOCKER-USER` и группами безопасности облака.
    - **База с `-p 5432:5432` «на всякий случай».** Базе обычно хватает внутренней сети, наружу публикуют только вход (nginx).
    - **`localhost` в строке подключения к соседнему контейнеру.** Нужно имя сервиса: `db:5432`.
    - **Сеть `host` ради удобства.** Теряется изоляция, возможны конфликты портов.

## Квиз

<div class="dp-quiz" data-quiz="m6-04"></div>

## На собеседовании

??? question "Какие типы сетевых драйверов есть в Docker?"
    **Хороший ответ.** `bridge` — по умолчанию, изолированная сеть на одном хосте с NAT наружу; пользовательские bridge-сети добавляют DNS по именам. `host` — сеть хоста без изоляции. `none` — без сети. `overlay` — между хостами в Swarm. `macvlan`/`ipvlan` — контейнер напрямую в физической сети. Плюс сторонние плагины.

??? question "Как контейнеры из одного Compose-проекта находят друг друга?"
    **Хороший ответ.** Compose создаёт для проекта пользовательскую bridge-сеть `<проект>_default` и подключает к ней все сервисы. Встроенный DNS Docker (127.0.0.11 внутри контейнера) разрешает имя сервиса в IP его контейнера, поэтому `app` подключается к `db:5432`. При нескольких репликах имя возвращает несколько адресов.

??? question "Чем отличается --add-host от extra_hosts?"
    **Хороший ответ.** По сути ничем: оба добавляют запись в `/etc/hosts` контейнера. `--add-host имя:IP` — флаг `docker run`, `extra_hosts` — тот же параметр в compose.yaml. Специальное значение `host-gateway` подставляет адрес хоста. Пример: `host.docker.internal:host-gateway`.

<div class="dp-done" data-id="m6-04"></div>

**Источники:** [Docker: Bridge network driver](https://docs.docker.com/engine/network/drivers/bridge/), [Networking overview](https://docs.docker.com/engine/network/), [Packet filtering and firewalls (Docker и ufw)](https://docs.docker.com/engine/network/packet-filtering-firewalls/), [Compose: extra_hosts](https://docs.docker.com/reference/compose-file/services/#extra_hosts).
