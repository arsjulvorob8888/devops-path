# 8. Квест-инцидент «Магазин не открывается»

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

!!! danger "14:05. Тикет от поддержки"
    «Клиенты пишут: `http://shop.quest:8080` не открывается. Вчера коллега „немного поправил сеть“ и ушёл в отпуск». Найдите все поломки, двигаясь по уровням снизу вверх: имя → адрес → порт → firewall → приложение. Подтверждение починки — `quest-check` с четырьмя ✅.

## Подготовка (3 мин)

Скопируйте блок целиком в терминал WSL2. Квест меняет только `/etc/hosts` (одна строка с пометкой `quest-m3`), одно правило iptables с комментарием `quest-m3` и файлы в `~/quest-m3` и `/etc/quest-m3`.

```bash
sudo apt-get install -y -qq iptables dnsutils >/dev/null
mkdir -p ~/quest-m3/www && echo "OK shop" > ~/quest-m3/www/index.html
sudo mkdir -p /etc/quest-m3
printf 'BIND=127.0.0.2\nPORT=8081\n' | sudo tee /etc/quest-m3/app.env >/dev/null
sudo tee /usr/local/bin/quest-shop >/dev/null <<'SH'
#!/usr/bin/env bash
# Перезапуск учебного магазина: читает /etc/quest-m3/app.env
set -euo pipefail
source /etc/quest-m3/app.env
pkill -f "quest-m3-shop" 2>/dev/null || true
cd "$HOME/quest-m3/www"
nohup bash -c "exec -a quest-m3-shop python3 -m http.server $PORT --bind $BIND" >/dev/null 2>&1 &
sleep 1; echo "shop запущен: $BIND:$PORT"
SH
sudo chmod 755 /usr/local/bin/quest-shop
echo "127.0.0.3 shop.quest # quest-m3" | sudo tee -a /etc/hosts >/dev/null
sudo iptables -I INPUT -p tcp --dport 8080 -m comment --comment quest-m3 -j DROP
quest-shop
sudo tee /usr/local/bin/quest-check >/dev/null <<'SH'
#!/usr/bin/env bash
fail=0; ok() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
[ "$(getent hosts shop.quest | awk '{print $1}')" = "127.0.0.1" ] && ok "shop.quest резолвится в 127.0.0.1" || bad "shop.quest резолвится не туда"
ss -tln | grep -qE '(127\.0\.0\.1|0\.0\.0\.0|\*):8080 ' && ok "магазин слушает порт 8080" || bad "на 8080 никто не слушает (или слушает не тот адрес)"
sudo iptables -S INPUT 2>/dev/null | grep -q 'quest-m3' && bad "в firewall осталось правило quest-m3" || ok "firewall не режет 8080"
curl -s -m 3 http://shop.quest:8080/ | grep -q "OK shop" && ok "curl http://shop.quest:8080 отвечает OK shop" || bad "магазин не открывается"
[ "$fail" -eq 0 ] && echo "🏆 Квест пройден!" || echo "Есть что чинить."
exit "$fail"
SH
sudo chmod 755 /usr/local/bin/quest-check
echo "Готово. Жалоба клиента: curl http://shop.quest:8080 не работает. Проверка: quest-check"
```

Начните с того, что видит клиент:

```bash
curl -v -m 5 http://shop.quest:8080/
quest-check
```

## План диагностики

| Уровень | Вопрос | Команды |
|---|---|---|
| Имя | В какой адрес резолвится имя и откуда это берётся? | `getent hosts shop.quest`, `grep shop /etc/hosts` |
| Порт | Кто и на каком адресе слушает? | `ss -tlnp`, `cat /etc/quest-m3/app.env` |
| Firewall | Не режет ли что-то пакеты? Таймаут или отказ? | `sudo iptables -S INPUT`, `curl -m 3 …; echo $?` (28 — таймаут, 7 — отказ) |
| Приложение | Отвечает ли сервис напрямую? | `curl http://127.0.0.1:ПОРТ/` |

??? tip "Подсказка 1"
    `getent` показывает то, что увидит любая программа. Сравните с `dig shop.quest`: почему dig ничего не знает про это имя?

??? tip "Подсказка 2"
    Сервис слушает не тот адрес и не тот порт. Где он берёт настройки? Как его перезапустить (`quest-shop`)?

??? tip "Подсказка 3"
    Когда имя и порт починены, а curl висит до таймаута, это почти всегда DROP. Удалить правило можно по номеру (`sudo iptables -L INPUT --line-numbers`, затем `sudo iptables -D INPUT N`) или повторив его с `-D`.

??? success "Разбор (откройте после попытки)"
    1. **DNS/hosts:** в `/etc/hosts` записано `127.0.0.3 shop.quest`. Нужно `127.0.0.1`: `sudo sed -i 's/^127.0.0.3 shop.quest/127.0.0.1 shop.quest/' /etc/hosts`.
    2. **Bind и порт:** в `/etc/quest-m3/app.env` указаны `BIND=127.0.0.2` и `PORT=8081`. Исправьте на `127.0.0.1` и `8080`, затем запустите `quest-shop`. Проверка: `ss -tlnp | grep 8080`.
    3. **Firewall:** `sudo iptables -D INPUT -p tcp --dport 8080 -m comment --comment quest-m3 -j DROP`.

    Урок: двигаться по уровням и на каждом шаге проверять одну гипотезу. Таймаут и отказ — разные диагнозы: refused — дошли, но никто не слушает, timeout — пакеты режутся по дороге.

<div class="dp-done" data-id="m3-quest" data-xp="100" data-label="Квест «Магазин не открывается» пройден"></div>

## Постмортем и веха (40 мин)

1. `notes/postmortem-m3.md` по шаблону из M1. Действия: изменения сети только через код и ревью, проверка порта в мониторинге, а не только ping.
2. **Веха проекта M3:** в репозитории `DevOps-MyPath` появляются `notes/networks.md` (ваша шпаргалка: уровни, CIDR, коды, команды диагностики) и `scripts/netcheck.sh`. Скрипт принимает URL и печатает DNS-адрес, открыт ли порт и время этапов `curl -w`, а при ошибке возвращает ненулевой код. Он должен проходить `shellcheck`. Коммит: `feat: netcheck — диагностика сайта по уровням`.

<div class="dp-done" data-id="m3-milestone" data-xp="100" data-label="Веха M3: notes/networks.md и scripts/netcheck.sh"></div>

## Уборка

```bash
pkill -f quest-m3-shop; sudo sed -i '/quest-m3/d' /etc/hosts
sudo iptables -D INPUT -p tcp --dport 8080 -m comment --comment quest-m3 -j DROP 2>/dev/null
sudo rm -rf /etc/quest-m3 /usr/local/bin/quest-shop /usr/local/bin/quest-check ~/quest-m3
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m3-08"></div>

## На собеседовании

??? question "Клиент пишет, что сайт открывается через раз. Что будете делать?"
    **Хороший ответ.** Уточнить: у всех или у части пользователей, с какого времени, какая ошибка. Проверить DNS: несколько A-записей, у части из них мёртвый сервер (`dig`, `curl --resolve` на каждый адрес). Проверить балансировщик и health-check: один из бэкендов отвечает 5xx. Посмотреть таймауты, лимиты соединений, TLS (разные сертификаты на разных узлах), MTU и потерю пакетов (`mtr`). Изучить логи и метрики по каждому бэкенду. Двигаться по уровням и сужать круг.

??? question "Сервис не отвечает. Опишите порядок диагностики сети."
    **Хороший ответ.** Снизу вверх: резолвится ли имя (`getent`, `dig`), есть ли маршрут (`ip route get`, `ping` или `mtr`, если ICMP не режут), открыт ли порт снаружи (`nc -zv`) и слушает ли сервис на нужном адресе (`ss -tlnp`), не режут ли firewall и группы безопасности (refused или timeout), отвечает ли приложение напрямую и что в его логах. На каждом шаге одна гипотеза.

??? question "Как посмотреть содержимое IP-пакета?"
    **Хороший ответ.** `tcpdump -i eth0 -nn -A port 80` или `-X` для hex. Запись в файл — `-w dump.pcap`, разбор — в Wireshark. Для HTTPS содержимое зашифровано, видны только заголовки IP/TCP и SNI в ClientHello.

<div class="dp-done" data-id="m3-08"></div>

**Источники:** `man iptables`, `man ss`, `man getent`, `man 5 hosts`, `man curl` (коды выхода 7 и 28), `man tcpdump`.
