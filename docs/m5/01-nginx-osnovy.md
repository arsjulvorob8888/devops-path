# 1. Nginx: веб-сервер, server и location

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎮 игра «Какой код ответа?» · +30 XP</span> <span class="dp-chip">🎤 вопросы: default_server, root vs alias, права на /data</span>

## Термин

- **Nginx** — веб-сервер и обратный прокси. Один мастер-процесс читает конфиг, а несколько worker-процессов обслуживают тысячи соединений через событийную модель (epoll). Сайты, API-шлюзы, Ingress в Kubernetes (M10) — почти везде nginx или его родственники.
- **Конфиг** — дерево блоков: `http { server { location { … } } }`. В Debian/Ubuntu главный файл — `/etc/nginx/nginx.conf`, сайты лежат в `/etc/nginx/sites-available/`, а включаются симлинком в `sites-enabled/`.
- **server** — виртуальный хост: какой порт слушать (`listen`) и на какие имена отвечать (`server_name`, сверяется с заголовком `Host`). Если имя не совпало ни с одним сервером, запрос получает **default_server** для этого порта (по умолчанию — первый в конфиге).
- **location** — правило для пути. Порядок выбора: точное совпадение `=`, затем самый длинный префикс; если у него нет `^~`, проверяются регулярные выражения `~` / `~*` в порядке записи.
- **root и alias**: `root /var/www/site;` + запрос `/img/a.png` → файл `/var/www/site/img/a.png`. `alias` подменяет совпавшую часть пути: `location /img/ { alias /data/pics/; }` → `/data/pics/a.png`.
- **try_files** проверяет файлы по очереди: `try_files $uri $uri/ =404;` — отдать файл, иначе каталог, иначе 404. Для SPA пишут `try_files $uri /index.html;`.
- **Логи**: `/var/log/nginx/access.log` (кто что запросил и какой код получил) и `error.log` (почему не получилось).

!!! example "Аналогия"
    Nginx — администратор бизнес-центра. `server_name` — табличка с названием компании на двери, `location` — указатели «бухгалтерия — 3 этаж». Посетитель без записи (неизвестный Host) идёт к той компании, что назначена «по умолчанию».

## Зачем

На собеседованиях nginx спрашивают постоянно: «что такое default_server», «nginx не читает файлы из /data, права 755 — что проверять», «как получить метрики nginx». В M6 им будет обслуживаться контейнер с вашим сайтом, в M10 — Ingress.

## Схема

```mermaid
flowchart LR
  C["Клиент: GET /img/a.png<br/>Host: devops.local"] --> L["listen 80"]
  L --> S{"server_name<br/>совпал?"}
  S -->|да| SV["server devops.local"]
  S -->|нет| D["default_server"]
  SV --> LC{"location"}
  LC -->|"= /healthz"| H["return 200"]
  LC -->|"/img/"| A["alias /data/pics/"]
  LC -->|"/"| R["root /var/www/site<br/>try_files"]
```

## Практика (4 ч)

```bash
sudo apt update && sudo apt install -y nginx
nginx -v                       # Ubuntu 24.04: 1.24.x, Debian 13: 1.26.x
sudo systemctl status nginx    # в WSL без systemd: sudo nginx
curl -I http://127.0.0.1/      # 200 и Server: nginx
```

Свой сайт:

```bash
sudo mkdir -p /var/www/devops-path
echo '<h1>devops-path</h1>' | sudo tee /var/www/devops-path/index.html
sudo tee /etc/nginx/sites-available/devops-path >/dev/null <<'NG'
server {
    listen 8080;
    server_name devops.local;
    root /var/www/devops-path;
    index index.html;

    location = /healthz { access_log off; default_type text/plain; return 200 "ok\n"; }
    location / { try_files $uri $uri/ =404; }

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
NG
sudo ln -s /etc/nginx/sites-available/devops-path /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx      # или sudo nginx -s reload
curl -i -H 'Host: devops.local' http://127.0.0.1:8080/healthz
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/nope   # 404
sudo tail -n 3 /var/log/nginx/access.log
```

Сломайте и почините права:

```bash
sudo chmod 600 /var/www/devops-path/index.html
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/   # 403
sudo tail -n 1 /var/log/nginx/error.log   # open() ... failed (13: Permission denied)
sudo chmod 644 /var/www/devops-path/index.html
```

`reload` перечитывает конфиг без обрыва соединений: мастер запускает новых воркеров, а старые доделывают свои запросы. `restart` рвёт соединения. Всегда сначала `nginx -t`.

## Мини-игра

По симптому определите код ответа. Победа — от 6 из 8.

<div class="dp-game" data-game="http"></div>

!!! warning "Частые ошибки"
    - **Забыли `nginx -t`** и сделали reload с ошибкой. Reload не применится, но restart уронит сайт.
    - **403 при правах 755 на файлы.** Нужен `x` на **все** каталоги пути (`namei -l /data/site/index.html`), а ещё проверьте SELinux/AppArmor.
    - **`alias` без завершающего `/`** в location с `/` на конце — пути склеиваются неправильно.
    - **Сайт по умолчанию** `default` перехватывает запросы на порт 80. Удалите симлинк `sites-enabled/default` или задайте `default_server` явно.

## Квиз

<div class="dp-quiz" data-quiz="m5-01"></div>

## На собеседовании

??? question "Что такое default_server в nginx?"
    **Хороший ответ.** Сервер, который обрабатывает запрос, если `Host` не совпал ни с одним `server_name` на этом `listen`. Если `default_server` не указан, им становится первый server для этого адреса и порта. Хорошая практика — отдельный default-сервер с `return 444` (закрыть соединение), чтобы сканеры по IP не попадали на настоящий сайт.

??? question "nginx не может прочитать файлы из /data, права на них 755. Что проверять?"
    **Хороший ответ.** `error.log` — там будет `Permission denied` и путь. Права на каждый каталог пути: у пользователя nginx (`www-data`) должен быть `x` на всех уровнях — `namei -l /data/site/index.html`. Владельца и группу. SELinux (`ls -Z`, контекст `httpd_sys_content_t`) или AppArmor. Наконец, что `root`/`alias` действительно указывают туда.

??? question "Как увидеть метрики nginx?"
    **Хороший ответ.** Модуль `stub_status` даёт активные соединения и число запросов. Коды ответов и время считают по access.log, в формате лога можно добавить `$request_time` и `$upstream_response_time`. Для Prometheus есть nginx-prometheus-exporter (M11). Для подробных метрик — nginx Plus или VTS-модуль.

<div class="dp-done" data-id="m5-01"></div>

**Источники:** [nginx: How nginx processes a request](https://nginx.org/en/docs/http/request_processing.html), [server_name](https://nginx.org/en/docs/http/server_names.html), [location](https://nginx.org/en/docs/http/ngx_http_core_module.html#location), [stub_status](https://nginx.org/en/docs/http/ngx_http_stub_status_module.html), [Beginner’s Guide](https://nginx.org/en/docs/beginners_guide.html).
