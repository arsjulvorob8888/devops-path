# 3. HTTPS в nginx: сертификаты, редирект, заголовки безопасности

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽ локально · ВМ Cloud.ru по желанию</span> <span class="dp-chip">🎤 вопросы: как настроить HTTPS и получить сертификат, несколько HTTPS-сайтов на одном IP</span>

## Термин

- **Сертификат** связывает доменное имя с открытым ключом и подписан центром сертификации (CA). Закрытый ключ остаётся на сервере (`chmod 600`, владелец root). В M3 вы смотрели TLS-рукопожатие через `openssl s_client`, теперь настраиваем сервер.
- **Let's Encrypt** — бесплатный CA, выдаёт сертификаты автоматически по протоколу **ACME**. Клиент **certbot** проверяет, что вы владеете доменом (HTTP-01 через порт 80 или DNS-01 через TXT-запись), и сам продлевает сертификат.
- **Срок жизни** сертификатов Let's Encrypt сейчас 90 дней. С 10 февраля 2027 года по умолчанию будет 64 дня, с 16 февраля 2028 — 45 дней. Вывод: продление только автоматическое, плюс мониторинг срока (M11).
- **SNI** (Server Name Indication) — клиент сообщает имя сайта ещё в начале TLS-рукопожатия. Поэтому на одном IP и порту 443 живут десятки HTTPS-сайтов с разными сертификатами.
- **HSTS** (`Strict-Transport-Security`) — заголовок «ходи ко мне только по HTTPS следующие N секунд». Браузер сам заменит `http://` на `https://`.
- **Заголовки безопасности**: `X-Content-Type-Options: nosniff` (не угадывать тип файла), `X-Frame-Options: DENY` или `Content-Security-Policy: frame-ancestors 'none'` (защита от встраивания во фрейм, кликджекинг), `Referrer-Policy`, `Content-Security-Policy` (откуда разрешено грузить скрипты). Заголовки для сайта devops-path мы включим в M7 через Render, а здесь учимся на nginx.

!!! example "Аналогия"
    Сертификат — паспорт сайта, CA — паспортный стол. SNI — посетитель называет на входе, к кому пришёл, и охранник показывает паспорт нужной компании. HSTS — табличка «только через главный вход», которую браузер запоминает.

## Схема

```mermaid
sequenceDiagram
  participant B as Браузер
  participant N as nginx
  B->>N: http://devops.local/
  N-->>B: 301 → https://devops.local/
  B->>N: ClientHello (SNI: devops.local)
  N-->>B: сертификат devops.local + ServerHello
  B->>N: GET / (зашифровано)
  N-->>B: 200 + Strict-Transport-Security, nosniff…
```

## Практика (4 ч)

### Вариант 1. Локально, самоподписанный сертификат (0 ₽)

```bash
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -subj "/CN=devops.local" -addext "subjectAltName=DNS:devops.local" \
  -keyout /etc/ssl/private/devops.local.key -out /etc/ssl/certs/devops.local.crt

sudo tee /etc/nginx/sites-available/devops-tls >/dev/null <<'NG'
server {
    listen 8081;
    server_name devops.local;
    return 301 https://$host:8443$request_uri;    # на реальном сервере: https://$host$request_uri
}
server {
    listen 8443 ssl;
    http2 on;                                     # nginx ≥ 1.25.1; в 1.24 пишут: listen 8443 ssl http2;
    server_name devops.local;
    root /var/www/devops-path;

    ssl_certificate     /etc/ssl/certs/devops.local.crt;
    ssl_certificate_key /etc/ssl/private/devops.local.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location = /healthz { access_log off; default_type text/plain; return 200 "ok\n"; }
    location / { try_files $uri $uri/ =404; }
}
NG
sudo ln -sf /etc/nginx/sites-available/devops-tls /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

curl -sI -H 'Host: devops.local' http://127.0.0.1:8081/ | grep -i location     # → https://devops.local:8443/
curl -sI --resolve devops.local:8443:127.0.0.1 --cacert /etc/ssl/certs/devops.local.crt \
  https://devops.local:8443/healthz                                             # 200 + заголовки
openssl s_client -connect 127.0.0.1:8443 -servername devops.local </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -enddate
```

`--resolve` подставляет IP для имени без правки `/etc/hosts`, а `--cacert` говорит curl доверять нашему самоподписанному сертификату. Без него будет ошибка `self-signed certificate` (код 60). Флаг `-k` её глушит, но привыкать к нему нельзя.

### Вариант 2. Настоящий сертификат на ВМ Cloud.ru (по желанию, ≈ 1 ₽/ч)

Нужен домен с A-записью на публичный IP ВМ и открытые 80 и 443 в группе безопасности (M3, урок 7).

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo certbot --nginx -d example.ru -m you@example.ru --agree-tos   # сам добавит ssl_* и редирект
sudo certbot renew --dry-run                                       # проверка автопродления
systemctl list-timers | grep certbot                               # таймер продления
```

Проверьте сайт на [SSL Labs](https://www.ssllabs.com/ssltest/) (цель — оценка A) и наберите безопасный набор шифров в [Mozilla SSL Configuration Generator](https://ssl-config.mozilla.org/). **После урока удалите ВМ и публичный IP.**

!!! warning "Частые ошибки"
    - **`add_header` в `location` отменяет все заголовки уровня `server`.** Директивы наследуются, только если на текущем уровне нет своих `add_header`. Повторите нужные или вынесите в `include`.
    - **Нет `always`.** Без него заголовки не добавляются к ответам 4xx и 5xx.
    - **HSTS с `includeSubDomains` и `preload` «на пробу».** Если какой-то поддомен без HTTPS, он станет недоступен, а preload-список откатывается месяцами. Начинайте с небольшого `max-age`.
    - **Цепочка без промежуточного сертификата.** Браузер может простить, а curl и мобильные клиенты — нет. Certbot кладёт правильный `fullchain.pem`.
    - **Ключ в Git или с правами 644.**

## Квиз

<div class="dp-quiz" data-quiz="m5-03"></div>

## На собеседовании

??? question "Как настроить HTTPS в nginx и как получить сертификат?"
    **Хороший ответ.** Получить сертификат: Let's Encrypt через certbot (HTTP-01 или DNS-01) с автопродлением, корпоративный CA или купленный. В nginx: `listen 443 ssl`, `ssl_certificate` (fullchain) и `ssl_certificate_key`, протоколы TLS 1.2 и 1.3, редирект с 80 на 443, HSTS. Проверить: `nginx -t`, `openssl s_client -servername`, SSL Labs. Настроить мониторинг срока действия.

??? question "Можно ли создать несколько HTTPS виртуальных хостов, используя один IP?"
    **Хороший ответ.** Да, благодаря SNI: клиент передаёт имя сервера в ClientHello, и nginx выбирает нужный server и сертификат. Альтернатива — один сертификат с несколькими именами в SAN или wildcard `*.example.ru`. Без SNI (очень старые клиенты) на одном IP:443 был бы только один сертификат.

??? question "Как запустить nginx на 443 порту не от root?"
    **Хороший ответ.** Порты ниже 1024 привилегированные. Обычно мастер nginx стартует от root, открывает порт и сбрасывает права воркеров до `www-data` (директива `user`). Полностью без root: capability `CAP_NET_BIND_SERVICE` (`setcap 'cap_net_bind_service=+ep' /usr/sbin/nginx` или `AmbientCapabilities` в systemd), слушать 8443 и пробросить порт через iptables или балансировщик, понизить `net.ipv4.ip_unprivileged_port_start`. В контейнерах так работает образ nginx-unprivileged на порту 8080 (M6).

<div class="dp-done" data-id="m5-03"></div>

**Источники:** [nginx: Configuring HTTPS servers](https://nginx.org/en/docs/http/configuring_https_servers.html), [add_header](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header), [Let's Encrypt: от 90 к 45 дням](https://letsencrypt.org/2025/12/02/from-90-to-45), [Let's Encrypt: 64 дня с февраля 2027](https://letsencrypt.org/2026/10/07/64-day-certs), [Certbot: инструкции](https://certbot.eff.org/instructions), [MDN: Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security), [OWASP Secure Headers](https://owasp.org/www-project-secure-headers/).
