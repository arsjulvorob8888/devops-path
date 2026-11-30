# 6. Финальный квест «Ночь перед демо» и веха курса

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, нужны только bash и python3</span>

!!! danger "Суббота, 09:00. Сообщение от тимлида"
    «Ночью магазин час не давал оформить заказ, а в понедельник у нас демо для заказчика. Логи nginx, деплоев и алертов — в архиве. К обеду нужен постмортем: когда началось, из-за чего, сколько ошибок, как быстро заметили и как быстро откатили. Цифры — только из логов.»

Это итоговый квест курса: grep, awk, sort и uniq из M1–M2, коды ответов из M5, деплой и откат из M7, алерты и MTTD из M11, постмортем из урока 2.

## Подготовка (2 мин)

```bash
# Финальный квест: создаёт ~/quest-m13 с логами одной плохой ночи
set -e
Q=~/quest-m13; rm -rf "$Q"; mkdir -p "$Q/logs"; cd "$Q"
python3 - <<'PY'
import random, hashlib, datetime as dt
r = random.Random(2026)
day = dt.datetime(2026, 12, 5, 21, 0, 0)
end = day + dt.timedelta(hours=2)
bad_from, bad_to = day.replace(hour=22, minute=8), day.replace(hour=22, minute=51)
paths = ["/", "/catalog", "/catalog?page=2", "/api/cart", "/api/checkout", "/static/app.js", "/healthz", "/favicon.ico"]
weights = [20, 15, 5, 15, 12, 20, 10, 3]
ips = ["203.0.113.%d" % i for i in range(5, 60)] + ["198.51.100.7"] * 10
t, lines, errs = day, [], {}
while t < end:
    t += dt.timedelta(seconds=r.randint(1, 9))
    p = r.choices(paths, weights)[0]
    code = 200
    if p == "/favicon.ico": code = 404
    if p == "/api/checkout" and bad_from <= t < bad_to and r.random() < 0.8: code = 500
    if p == "/api/cart" and bad_from <= t < bad_to and r.random() < 0.15: code = 502
    if code >= 500: errs[p] = errs.get(p, 0) + 1
    method = "POST" if p.startswith("/api/") else "GET"
    size = 0 if code >= 400 else r.randint(300, 40000)
    lines.append('%s - - [%s +0300] "%s %s HTTP/1.1" %d %d "-" "Mozilla/5.0"' % (r.choice(ips), t.strftime("%d/%b/%Y:%H:%M:%S"), method, p, code, size))
open("logs/access.log", "w").write("\n".join(lines) + "\n")
open("logs/deploy.log", "w").write(
    "2026-12-05 21:15:02 deploy ok commit=5e8a0b2 msg=\"docs: README\"\n"
    "2026-12-05 22:07:40 deploy ok commit=a3f9c1e msg=\"feat: новый расчёт скидок в корзине\"\n"
    "2026-12-05 22:51:12 deploy ok commit=7b2d4e0 msg=\"revert: feat: новый расчёт скидок в корзине\"\n")
open("logs/alerts.log", "w").write(
    "2026-12-05 21:32:00 FIRING  DiskWillFillIn24h instance=web-1 severity=warning\n"
    "2026-12-05 21:47:00 RESOLVED DiskWillFillIn24h instance=web-1\n"
    "2026-12-05 22:13:00 FIRING  HighErrorRate job=shop severity=critical\n"
    "2026-12-05 22:56:00 RESOLVED HighErrorRate job=shop\n")
ans = {"start": "22:08", "commit": "a3f9c1e", "errors": str(sum(errs.values())),
       "path": max(errs, key=errs.get), "mttd": "5", "rollback": "43"}
first_min = [l for l in lines if '" 50' in l][0].split(":")[1:3]
ans["start"] = ":".join(first_min)
with open(".answers.sha256", "w") as f:
    for k, v in ans.items(): f.write("%s %s\n" % (k, hashlib.sha256(v.encode()).hexdigest()))
PY
cat > answers.txt <<'EOF'
# Заполните значения после «=» (без пробелов). Время — ЧЧ:ММ по МСК.
start=      # минута первого ответа 5xx
commit=     # короткий хеш коммита, который всё сломал
errors=     # сколько всего ответов 5xx в access.log
path=       # путь, который дал больше всего 5xx
mttd=       # минут от первого 5xx до срабатывания критичного алерта
rollback=   # минут от первого 5xx до деплоя отката
EOF
cat > .quest-check <<'EOF'
#!/usr/bin/env bash
# Проверка финального квеста: сверяет answers.txt с хешами правильных ответов
cd "$(dirname "$0")"; ok=0
while read -r key hash; do
  val=$(grep -E "^$key=" answers.txt | head -1 | cut -d= -f2 | sed 's/#.*//; s/[[:space:]]//g')
  if [ -n "$val" ] && [ "$(printf '%s' "$val" | sha256sum | cut -d' ' -f1)" = "$hash" ]; then
    echo "✅ $key=$val"; else echo "❌ $key — неверно или пусто"; ok=1; fi
done < .answers.sha256
[ $ok = 0 ] && echo "🎉 Инцидент расследован. Курс пройден — пишите постмортем!"; exit $ok
EOF
chmod +x .quest-check
echo "Готово: cd ~/quest-m13 && ls logs && ./.quest-check"
```

Заполните `answers.txt` и запускайте `./.quest-check`, пока все строки не станут ✅. Правильные ответы хранятся только в виде хешей — подсмотреть их в проверке не выйдет.

## Расследование

1. Посмотрите на формат строк `logs/access.log`: какое поле — время, какое — путь, какое — код ответа (`awk '{print $4, $7, $9}' logs/access.log | head`).
2. Найдите первый ответ 5xx и его минуту.
3. Сопоставьте с `logs/deploy.log`: какой деплой был прямо перед этим?
4. Посчитайте все 5xx и разбейте по путям.
5. По `logs/alerts.log` найдите критичный алерт: через сколько минут после первого 5xx он сработал? Не перепутайте с алертом-шумом.
6. Через сколько минут после первого 5xx выкатили откат?

??? tip "Подсказка 1: поля"
    В формате combined nginx `$4` — `[05/Dec/2026:22:08:03`, `$7` — путь, `$9` — код. Условие «код начинается с 5»: `awk '$9 ~ /^5/'`.

??? tip "Подсказка 2: подсчёт по путям"
    `awk '$9 ~ /^5/ {print $7}' logs/access.log | sort | uniq -c | sort -rn` — классика из M1, её спрашивают на собеседованиях.

??? success "Разбор и решение"
    ```bash
    cd ~/quest-m13
    awk '$9 ~ /^5/' logs/access.log | head -1            # первый 5xx: 22:08:03, POST /api/checkout
    grep -B1 -A1 a3f9c1e logs/deploy.log                 # 22:07:40 — деплой a3f9c1e «новый расчёт скидок»
    awk '$9 ~ /^5/ {n++} END {print n}' logs/access.log  # всего 5xx
    awk '$9 ~ /^5/ {print $7}' logs/access.log | sort | uniq -c | sort -rn
    #   59 /api/checkout
    #    9 /api/cart
    grep critical logs/alerts.log                        # 22:13 FIRING HighErrorRate → MTTD 5 минут
    grep revert logs/deploy.log                          # 22:51:12 откат → 43 минуты от первого 5xx
    ```

    Ответы: `start=22:08`, `commit=a3f9c1e`, `errors=68` (число из вашей команды), `path=/api/checkout`, `mttd=5`, `rollback=43`.

    Что это значит. Деплой в 22:07 сломал оформление заказа (80 % запросов `/api/checkout` — 500) и задел корзину (502). Алерт сработал через 5 минут — мониторинг отработал. А вот откат занял ещё 38 минут после алерта: время ушло на отладку на проде вместо немедленного отката. Алерт `DiskWillFillIn24h` в 21:32 — шум, не связанный с инцидентом. Задачи постмортема: автоматический откат или канареечный деплой при росте 5xx, ссылка на runbook «откат» в аннотации `HighErrorRate`, тест на расчёт скидок в CI, правило «сначала откат, потом разбор».

<div class="dp-done" data-id="m13-quest" data-xp="100" data-label="Финальный квест «Ночь перед демо» пройден"></div>

## Постмортем (30 мин)

`architecture/postmortems/quest-m13-checkout.md` по шаблону урока 2: влияние (68 неуспешных запросов, из них 59 — неоформленные заказы), хронология из логов, MTTD 5 минут и время до отката 43 минуты, 5 почему, задачи с владельцами. Это последний постмортем курса — и хорошая история для собеседования.

## 🏁 Веха курса: демо проекта и готовое резюме

!!! success "Демо проекта и готовое резюме"
    1. `architecture/` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/tree/main/architecture): README со схемами C4, путь коммита, окружения и стоимость; три ADR; runbook; постмортемы.
    2. `architecture/demo.md` — сценарий на 5 минут; запись демо по ссылке в README.
    3. Резюме под вакансии «DevOps, 1–3 года» с блоком проекта и ссылкой на GitHub; README профиля GitHub.
    4. Три мок-собеседования проведены и разобраны, средняя оценка по рубрике — 1,5 и выше.
    5. README проекта для работодателя: что это, схема, бейдж CI, ссылка на сайт и видео, «что я сделал сам». CHANGELOG, тег `v1.0.0`.

<div class="dp-done" data-id="m13-milestone" data-xp="100" data-label="Веха курса: демо и резюме готовы"></div>

```mermaid
flowchart LR
  M0["M0–M2: Linux, Bash, Python"] --> M3["M3–M5: сети, Git, веб"] --> M6["M6–M7: Docker, CI/CD"]
  M6 --> M8["M8–M9: облако, Terraform, Ansible"] --> M10["M10: Kubernetes"] --> M11["M11–M12: мониторинг, безопасность"]
  M11 --> M13(("M13: демо, резюме, оффер"))
```

## Уборка

```bash
rm -rf ~/quest-m13
```

Проверьте, что в Cloud.ru не осталось ВМ, дисков и публичных IP из лаб курса: личный кабинет → проекты → ресурсы. Всё лишнее — `terraform destroy`.

## Итоговый квиз курса

<div class="dp-quiz" data-quiz="m13-06"></div>

## На собеседовании

??? question "Что такое канареечный деплой и как он помог бы в этом инциденте?"
    **Хороший ответ.** Новая версия сначала получает малую долю трафика (1–10 %), метрики канарейки сравниваются с основной версией; при росте ошибок выкатка автоматически останавливается и откатывается. В инциденте 500-е увидели бы на 5 % пользователей за пару минут, и откат случился бы без человека. Реализации: Argo Rollouts, Flagger, веса в Ingress или Gateway API. Альтернатива — blue-green с быстрым переключением.

??? question "Как вы бы ускорили откат?"
    **Хороший ответ.** Откат — первая реакция, без обсуждений: кнопка или одна команда (`helm rollback`, `kubectl rollout undo`, Rollback в PaaS), описанная в runbook и проверенная на учениях. Артефакты неизменяемые, предыдущая версия всегда доступна. Миграции БД обратно совместимые (expand/contract), чтобы откат кода не ломал данные. Автоматический откат по SLO-алерту. Метрика «время до отката» — в каждом постмортеме.

??? question "Чему вы научились за время подготовки?"
    **Хороший ответ.** Не список инструментов, а выводы: «Сначала восстановить, потом разбираться. Любая проверка, которой нет в CI, однажды сломается. Секреты — вне Git с первого дня. Мониторинг тоже надо тестировать. Решения записывать вместе с минусами». И конкретный пример из проекта на каждый вывод.

<div class="dp-done" data-id="m13-06"></div>

**Источники:** [nginx: формат логов](https://nginx.org/ru/docs/http/ngx_http_log_module.html), [Argo Rollouts](https://argoproj.github.io/argo-rollouts/), [Google SRE: Canarying Releases](https://sre.google/workbook/canarying-releases/), [DORA: метрики доставки](https://dora.dev/guides/dora-metrics-four-keys/), [Google SRE: Postmortem Culture](https://sre.google/sre-book/postmortem-culture/).
