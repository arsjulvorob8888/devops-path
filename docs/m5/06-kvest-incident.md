# 6. Квест-инцидент «Магазин отдаёт 403, 502 и 500»

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

!!! danger "Понедельник, 09:05. Сообщение от менеджера"
    «После выходных магазин на порту 8085 не открывается: главная пишет 403 Forbidden, а мобильное приложение ругается на /api/health. Вчера кто-то "наводил порядок" на сервере». Задача: починить главную, API и доступ к базе, не отключая проверки безопасности.

## Подготовка (2 мин)

Нужны nginx и PostgreSQL из уроков 1 и 4. Скрипт создаёт сайт `quest-m5` на порту 8085, бэкенд на Python и базу `quest`.

```bash
# Квест M5: «502 и все-все-все». Нужны nginx и postgresql из уроков 1 и 4.
sudo mkdir -p /var/www/quest-m5
echo '<h1>Shop M5</h1>' | sudo tee /var/www/quest-m5/index.html >/dev/null
sudo chmod 600 /var/www/quest-m5/index.html
sudo tee /etc/nginx/sites-available/quest-m5 >/dev/null <<'NG'
server {
    listen 8085;
    server_name _;
    root /var/www/quest-m5;
    location / { try_files $uri $uri/ =404; }
    location /api/ { proxy_pass http://127.0.0.1:9000; }
}
NG
sudo ln -sf /etc/nginx/sites-available/quest-m5 /etc/nginx/sites-enabled/quest-m5
sudo -u postgres psql -q <<'SQL'
DROP DATABASE IF EXISTS quest; DROP ROLE IF EXISTS quest_app;
CREATE ROLE quest_app NOLOGIN PASSWORD 'quest';
CREATE DATABASE quest OWNER quest_app;
SQL
sudo tee /usr/local/bin/quest-m5-app >/dev/null <<'PY'
#!/usr/bin/env python3
# API магазина: /api/health проверяет подключение к PostgreSQL
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
DSN = "postgresql://quest_app:quest@127.0.0.1:5432/quest"
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        r = subprocess.run(["psql", DSN, "-tAc", "select 1"], capture_output=True, text=True)
        ok = r.returncode == 0
        body = ("ok\n" if ok else "db error: " + r.stderr.strip() + "\n").encode()
        self.send_response(200 if ok else 500); self.end_headers(); self.wfile.write(body)
HTTPServer(("127.0.0.1", 9001), H).serve_forever()
PY
sudo chmod +x /usr/local/bin/quest-m5-app
pgrep -f quest-m5-app >/dev/null || (nohup /usr/local/bin/quest-m5-app >/tmp/quest-m5-app.log 2>&1 &)
sudo tee /usr/local/bin/quest-check-m5 >/dev/null <<'SH'
#!/usr/bin/env bash
fail=0; ok() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
sudo nginx -t 2>/dev/null && ok "конфиг nginx валиден" || bad "nginx -t ругается"
[[ $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8085/) == 200 ]] && ok "главная отдаёт 200" || bad "главная: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8085/)"
code=$(curl -s -o /tmp/qm5 -w '%{http_code}' http://127.0.0.1:8085/api/health)
[[ $code == 200 ]] && ok "API и база отвечают" || bad "API: $code $(head -c 120 /tmp/qm5)"
((fail)) && echo "Ещё не всё 🙂" || echo "🎉 Магазин работает. Квест пройден!"
exit $fail
SH
sudo chmod +x /usr/local/bin/quest-check-m5
(sudo systemctl reload nginx 2>/dev/null || sudo nginx -s reload)
echo "Готово: curl -i http://127.0.0.1:8085/  Проверка: quest-check-m5"
```

```bash
curl -i http://127.0.0.1:8085/              # 403
curl -i http://127.0.0.1:8085/api/health    # 502
quest-check-m5
```

## Подсказки

??? tip "Подсказка 1: с чего начать?"
    Код ответа — только симптом. Причину nginx пишет в `/var/log/nginx/error.log`: `sudo tail -n 5 /var/log/nginx/error.log`. Для каждой строки задайте вопрос: «какой файл или какой адрес?»

??? tip "Подсказка 2: 502"
    На каком порту прокси ищет бэкенд и на каком бэкенд реально слушает? `grep proxy_pass /etc/nginx/sites-available/quest-m5` и `sudo ss -ltnp | grep python`.

??? tip "Подсказка 3: после 502 появилась 500"
    Это прогресс: nginx достучался, ошибка теперь в приложении. Прочитайте тело ответа — там текст ошибки PostgreSQL. Посмотрите атрибуты роли: `sudo -u postgres psql -c '\du quest_app'`.

??? success "Разбор (откройте после попытки)"
    ```bash
    sudo tail -n 5 /var/log/nginx/error.log
    # open() "/var/www/quest-m5/index.html" failed (13: Permission denied) → 403
    sudo chmod 644 /var/www/quest-m5/index.html

    # connect() failed (111: Connection refused) ... upstream: "http://127.0.0.1:9000/api/health" → 502
    sudo ss -ltnp | grep 900      # бэкенд слушает 127.0.0.1:9001
    sudo sed -i 's/127.0.0.1:9000/127.0.0.1:9001/' /etc/nginx/sites-available/quest-m5
    sudo nginx -t && sudo systemctl reload nginx       # или sudo nginx -s reload

    curl -s http://127.0.0.1:8085/api/health
    # db error: ... FATAL:  role "quest_app" is not permitted to log in → 500
    sudo -u postgres psql -c "ALTER ROLE quest_app LOGIN;"
    quest-check-m5
    ```

    Почему так: три разных кода — три разных слоя. 403 — файловая система и права, 502 — связь nginx с бэкендом, 500 — само приложение и его база. Права на файл чинят до 644, а не 777: nginx нужно только чтение. Профилактика: конфиги в Git и выкатка через CI (M7), а не ручные правки на сервере; проверка `/healthz` в мониторинге (M11).

<div class="dp-done" data-id="m5-quest" data-xp="100" data-label="Квест «403, 502 и 500» пройден"></div>

## 🏁 Веха проекта M5

!!! success "Что сделать в своём репозитории DevOps-MyPath"
    1. `nginx/devops-path.conf` — конфиг сайта: редирект на HTTPS, `ssl_*`, `/healthz`, gzip, заголовки безопасности с `always` (урок 3). Проверка: `sudo nginx -t` и `curl -I` с заголовками.
    2. `scripts/pg_backup.sh` — бэкап с ротацией и проверкой `pg_restore --list` (урок 5).
    3. `notes/web-stack.md`: схема «клиент → nginx → приложение → PostgreSQL» в Mermaid и таблица «код ответа → где искать».
    4. По желанию: настоящий сертификат Let's Encrypt на ВМ Cloud.ru, оценка A на SSL Labs, скриншот в notes. ВМ после проверки удалить.

<div class="dp-done" data-id="m5-milestone" data-xp="100" data-label="Веха M5: конфиг nginx с HTTPS, бэкап PostgreSQL"></div>

## Постмортем (15 мин)

`notes/postmortem-m5.md`: хронология, три причины по слоям, как нашли (error.log, ss, тело ответа), что изменить (конфиги в Git, healthcheck и алерты, запрет ручных правок).

## Уборка

```bash
pkill -f quest-m5-app
sudo rm -f /etc/nginx/sites-enabled/quest-m5 /etc/nginx/sites-available/quest-m5 /usr/local/bin/quest-m5-app /usr/local/bin/quest-check-m5
sudo rm -rf /var/www/quest-m5
sudo -u postgres psql -c "DROP DATABASE quest;" -c "DROP ROLE quest_app;"
sudo nginx -t && (sudo systemctl reload nginx || sudo nginx -s reload)
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m5-06"></div>

## На собеседовании

??? question "Сайт за nginx отдаёт 502. Ваши действия?"
    **Хороший ответ.** `error.log` nginx: `connect() failed (111)` — бэкенд не слушает (не запущен, не тот порт или адрес), `upstream prematurely closed` — бэкенд падает на запросе, `no live upstreams` — все серверы помечены нерабочими. Проверить процесс и порт (`systemctl status`, `ss -ltnp`), запрос на бэкенд в обход nginx (`curl 127.0.0.1:9001`), логи приложения, ресурсы (OOM killer в `dmesg`). Если бэкенд в контейнере — слушает ли он `0.0.0.0`, а не `127.0.0.1` внутри контейнера.

??? question "Как работает HTTPS?"
    **Хороший ответ.** TCP-соединение, затем TLS-рукопожатие: клиент отправляет ClientHello с поддерживаемыми шифрами и SNI, сервер отвечает сертификатом и параметрами обмена ключами. Клиент проверяет цепочку сертификата до доверенного корня, имя и срок. Стороны по ECDHE вырабатывают общий сеансовый ключ, дальше HTTP идёт в зашифрованном виде симметричным шифром. В TLS 1.3 рукопожатие занимает один круг (1-RTT).

<div class="dp-done" data-id="m5-06"></div>

**Источники:** [nginx: ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html), [nginx: Debugging](https://nginx.org/en/docs/debugging_log.html), [PostgreSQL: ALTER ROLE](https://www.postgresql.org/docs/current/sql-alterrole.html), RFC 9110 (коды 403, 500, 502).
