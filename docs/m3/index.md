# 🌐 M3 · Сети

<span class="dp-chip">⏱ 40 ч</span> <span class="dp-chip">📅 недели 5–7</span> <span class="dp-chip">💸 0 ₽ (ВМ Cloud.ru по желанию ≈ 1 ₽)</span> <span class="dp-chip">🎤 Сети: 71 вопрос в банке</span>

Сеть — то место, где инженер либо быстро находит причину, либо часами гадает. В модуле вы пройдёте весь путь запроса: адреса и подсети, TCP/UDP, DNS, HTTP и TLS, SSH и бастион, firewall, NAT и группы безопасности Cloud.ru. В конце — квест с поломками на трёх уровнях сразу.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Модель TCP/IP](01-model-tcp-ip.md) | 5 ч | WSL2, tcpdump | — |
| [2. Подсети, CIDR и маршрутизация](02-podseti-i-cidr.md) | 6 ч | ipcalc, Python | 🧮 Подсети |
| [3. TCP и UDP, порты](03-tcp-i-udp.md) | 5 ч | nc, ss | — |
| [4. DNS](04-dns.md) | 5 ч | dig | — |
| [5. HTTP и TLS](05-http-i-tls.md) | 6 ч | curl -w, openssl | — |
| [6. SSH глубже](06-ssh-glubzhe.md) | 4 ч | ssh config, туннели | — |
| [7. Firewall, NAT, группы безопасности](07-firewall-i-nat.md) | 5 ч | ufw, iptables, Cloud.ru | — |
| [8. Квест «Магазин не открывается»](08-kvest-incident.md) | 4 ч | WSL2 | +100 XP |

```mermaid
flowchart LR
  A["IP, MAC, ARP"] --> B["CIDR и маршруты"] --> C["TCP / UDP"] --> D["DNS"] --> E["HTTP + TLS"] --> F["SSH, бастион"] --> G["Firewall, NAT, SG"] --> H((Квест))
```

!!! success "Веха портфолио-проекта"
    `notes/networks.md` и `scripts/netcheck.sh` — диагностика сайта по уровням: DNS → порт → TLS → HTTP. Подробно — в [уроке 8](08-kvest-incident.md#постмортем-и-веха-40-мин).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m3"></div>

## Чек-лист модуля

- [ ] Сданы 8 квизов (каждый от 70 %)
- [ ] Выиграна мини-игра «Подсети»
- [ ] Без подсказок объясняете «что происходит, когда вводишь адрес в браузере»
- [ ] Квест решён, постмортем записан, `netcheck.sh` в репозитории
- [ ] Если создавали ВМ в Cloud.ru — она **удалена**
