# 2. Reverse proxy и балансировка

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: 502 vs 504, балансировка upstream, L4 vs L7, проверить сервер за балансировщиком</span>

## Термин

- **Обратный прокси** принимает запросы клиентов и пересылает их приложениям (upstream), которые спрятаны во внутренней сети. Зачем: один вход на 80/443, TLS в одном месте, раздача статики, кэш, лимиты, балансировка.
- **proxy_pass** — куда пересылать. `proxy_pass http://127.0.0.1:9001;` (без URI) передаёт путь как есть. `proxy_pass http://127.0.0.1:9001/;` (со слэшем) заменяет совпавшую часть location.
- **upstream** — группа серверов. По умолчанию — **round-robin**; есть `least_conn`, `ip_hash`, `hash`, веса `weight=`, резерв `backup`. Пассивные проверки: после `max_fails` ошибок сервер выключается на `fail_timeout`.
- **Заголовки**: прокси по умолчанию подставляет свой `Host` (имя из proxy_pass), а приложение видит IP прокси. Поэтому передают `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.
- **Таймауты**: `proxy_connect_timeout` (установить соединение, 60 с по умолчанию), `proxy_read_timeout` (ждать ответ, 60 с).
- **Коды прокси**: **502 Bad Gateway** — не смог подключиться или получил мусор (бэкенд не запущен, не тот порт, упал). **504 Gateway Timeout** — подключился, но не дождался ответа.
- **L4 и L7**: L4-балансировщик видит только IP и порт (TCP/UDP), быстрый, не понимает HTTP. L7 понимает HTTP: маршрутизирует по пути, Host, заголовкам, может менять запрос. Nginx умеет оба (`stream {}` для L4).

!!! example "Аналогия"
    Обратный прокси — ресепшн ресторана. Гости говорят с одним администратором, а он распределяет заказы по поварам. 502 — «повар не отвечает по телефону кухни», 504 — «повар взял заказ, но не приготовил вовремя».

## Схема

```mermaid
flowchart LR
  U["Клиенты"] -->|":443"| N["nginx<br/>TLS, статика, лимиты"]
  N -->|"round-robin"| A1["app :9101"]
  N --> A2["app :9102"]
  N -.->|"/static/"| F["/var/www/static"]
  A1 & A2 --> DB[("PostgreSQL")]
```

## Практика (4 ч)

Два «приложения» и балансировщик:

```bash
mkdir -p ~/lab5/b9101 ~/lab5/b9102 && cd ~/lab5
echo "backend 9101" > b9101/index.html; echo "backend 9102" > b9102/index.html
python3 -m http.server 9101 --bind 127.0.0.1 -d b9101 &
python3 -m http.server 9102 --bind 127.0.0.1 -d b9102 &

sudo tee /etc/nginx/sites-available/lab5 >/dev/null <<'NG'
upstream app {
    server 127.0.0.1:9101 max_fails=2 fail_timeout=10s;
    server 127.0.0.1:9102 max_fails=2 fail_timeout=10s;
}
server {
    listen 8090;
    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;               # по умолчанию к upstream идёт HTTP/1.0
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 2s;
        proxy_read_timeout 5s;
    }
}
NG
sudo ln -sf /etc/nginx/sites-available/lab5 /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
for i in 1 2 3 4; do curl -s http://127.0.0.1:8090/; done   # 9101, 9102, 9101, 9102
```

Ломаем и смотрим коды:

```bash
kill %1 %2                                   # оба бэкенда остановлены
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8090/   # 502
sudo tail -n 1 /var/log/nginx/error.log      # connect() failed (111: Connection refused)

# «медленный» бэкенд: отвечает через 8 секунд
python3 -c "
import time, http.server as h
class H(h.BaseHTTPRequestHandler):
    def do_GET(s): time.sleep(8); s.send_response(200); s.end_headers()
h.HTTPServer(('127.0.0.1', 9101), H).serve_forever()" &
sudo sed -i '/127.0.0.1:9102/d' /etc/nginx/sites-available/lab5 && sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w '%{http_code} %{time_total}\n' http://127.0.0.1:8090/   # 504 через ~5 с
kill %3
```

Интересный момент: если в upstream два сервера, один «тормозит», а второй выключен, клиент получит **502**, а не 504. Nginx по таймауту перешёл к следующему серверу (`proxy_next_upstream error timeout` по умолчанию), а тот отказал в соединении. Поэтому всегда смотрите `error.log`, а не только код.

!!! warning "Частые ошибки"
    - **Не передали `Host` и `X-Forwarded-Proto`.** Приложение строит ссылки на `http://app/`, бесконечные редиректы на https.
    - **Приложение слушает 127.0.0.1 в другом контейнере или на другой машине.** Для прокси это «Connection refused» → 502.
    - **Огромный `proxy_read_timeout` вместо исправления медленного запроса.** Таймаут — симптом, ищите причину в приложении и базе.
    - **Неидемпотентные запросы повторяются на другой upstream.** С версии 1.9.13 nginx по умолчанию не повторяет POST, если запрос уже ушёл на сервер — не включайте `non_idempotent` без понимания.

## Квиз

<div class="dp-quiz" data-quiz="m5-02"></div>

## На собеседовании

??? question "Выполняет ли nginx балансировку между upstream-серверами и как?"
    **Хороший ответ.** Да, через блок `upstream`. По умолчанию round-robin с учётом `weight`; есть `least_conn`, `ip_hash` и `hash` для «липких» сессий. Пассивные проверки здоровья: `max_fails`/`fail_timeout`. Активные health checks — в nginx Plus или во внешнем балансировщике (облачный LB, HAProxy).

??? question "Чем отличаются 502 и 504?"
    **Хороший ответ.** 502 — прокси не получил валидный ответ: соединение отклонено, бэкенд упал или вернул некорректный ответ. 504 — соединение есть, но ответ не пришёл за таймаут. Диагностика: `error.log` nginx, жив ли процесс и слушает ли порт (`ss -ltnp`), `curl` на бэкенд напрямую в обход прокси, логи приложения и медленные запросы в базе.

??? question "Разница L4 и L7 балансировщика?"
    **Хороший ответ.** L4 работает с TCP/UDP-соединениями по IP и порту: быстрее, не терминирует TLS, не видит HTTP. L7 разбирает HTTP: маршрутизация по Host и пути, заголовки, cookies, ретраи, кэш, WAF. Пример: облачный Network LB — L4, nginx/Ingress/Application LB — L7.

??? question "Как проверить конкретный сервер, стоящий за балансировщиком?"
    **Хороший ответ.** Обратиться к нему напрямую по внутреннему IP и порту: `curl -H 'Host: site.ru' http://10.0.1.5:8080/healthz`. Для HTTPS — `curl --resolve site.ru:443:10.0.1.5 https://site.ru/`: SNI и сертификат останутся правильными. Ещё можно добавить в ответ заголовок с именем бэкенда (`add_header X-Upstream $upstream_addr`).

<div class="dp-done" data-id="m5-02"></div>

**Источники:** [ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html), [ngx_http_upstream_module](https://nginx.org/en/docs/http/ngx_http_upstream_module.html), [HTTP Load Balancing](https://docs.nginx.com/nginx/admin-guide/load-balancer/http-load-balancer/), RFC 9110 (коды 502 и 504).
