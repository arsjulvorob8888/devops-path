# 7. Деплой на Render, стратегии выкатки и заголовки безопасности

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽ (static site на Render бесплатный)</span> <span class="dp-chip">🎤 вопросы: zero-downtime, blue-green vs canary, откат, откат с миграцией</span>

## Термин

- **Автодеплой Render** — Render сам следит за веткой `main`: новый коммит → сборка `buildCommand` → публикация `staticPublishPath`. Упала сборка — остаётся работать прошлая версия.
- **Deploy hook** — секретный URL `https://api.render.com/deploy/srv-…?key=…`. POST на него запускает деплой. Его вызывают из CI, когда автодеплой выключен и деплой должен идти только после зелёного пайплайна.
- **Blueprint (`render.yaml`)** — инфраструктура Render как код: тип сервиса, команды, фильтры, заголовки. Применяется, только если сервис связан с Blueprint.
- **Стратегии выкатки**: **rolling** (по одному экземпляру), **blue-green** (две среды, переключение трафика целиком), **canary** (новая версия сначала на малую долю трафика), **feature flags** (код выкачен, функция включается флагом).
- **Откат** (rollback) — возврат к прошлой проверенной версии. На Render — кнопка **Rollback** у прошлого деплоя. Важно: откат не возвращает заголовки и редиректы static site, а откат из Dashboard выключает автодеплой.
- **Заголовки безопасности**: `Content-Security-Policy` (CSP, откуда браузеру можно грузить скрипты, стили, шрифты), `X-Frame-Options: DENY` и `frame-ancestors 'none'` (сайт нельзя встроить во фрейм — защита от clickjacking), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (HSTS).

!!! example "Аналогия"
    Blue-green — два одинаковых зала: гостей переводят в новый целиком, старый ждёт на случай отката. Canary — сначала пустить в новый зал одного гостя и посмотреть, всё ли в порядке. CSP — список поставщиков, у которых ресторану разрешено закупать продукты: чужая доставка не пройдёт на кухню.

## Зачем

Деплой — последний шаг пайплайна и самый рискованный. Сайт курса деплоится на Render, и до M7 ответ сервера содержал только `X-Content-Type-Options` и HSTS от Cloudflare. CSP и запрет фреймов — дешёвая защита, которую проверяют сканеры вроде Mozilla Observatory и OWASP Secure Headers.

## Схема

```mermaid
flowchart LR
  C["CI зелёный"] --> M["merge в main"]
  M --> R["Render: build"]
  R -->|"ok"| L["новая версия live"]
  R -->|"ошибка"| O["остаётся прошлая версия"]
  L -->|"инцидент"| B["Rollback к прошлому деплою"]
  B --> F["fix → новый коммит → автодеплой снова"]
```

## Практика (4 ч)

### 1. Посмотреть заголовки (15 мин)

```bash
curl -sI https://devops-path-f3e3.onrender.com/ | grep -iE 'content-security|x-frame|nosniff|referrer|permissions|strict-transport'
```

### 2. CSP для сайта на MkDocs Material (1,5 ч)

Чтобы составить политику, нужно знать, что грузит страница. Мы проверили собранный сайт курса:

- три встроенных `<script>` Material на каждой странице (настройки темы, палитра, якоря) — нужен `'unsafe-inline'` или хеши. Хеш встроенного скрипта зависит от глубины страницы (`new URL("..", location)`), поэтому на сайте шесть разных хешей, и они меняются при обновлении темы;
- mermaid, `game.js`, поиск — свои файлы с того же домена (`'self'`), поиск работает в Web Worker;
- шрифты локальные, картинки — свои и `data:`;
- кнопка репозитория в шапке запрашивает `https://api.github.com`.

Политика курса — компромисс «надёжно и не ломает сайт»:

```text
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://api.github.com;
worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self';
frame-ancestors 'none'; upgrade-insecure-requests
```

Строже — хеши вместо `'unsafe-inline'`, но тогда при каждом обновлении темы их нужно пересчитывать в CI, иначе сломается сайт.

**Проверка до прода.** Мы подняли образ сайта с этими заголовками (nginx из урока 3) и прошли 8 страниц в Chromium через Playwright: 0 нарушений CSP в консоли, mermaid-схемы рисуются, игра и квизы работают, поиск находит 10 результатов. Повторите у себя: `docker run -p 127.0.0.1:8099:8080 devops-path:ci`, откройте сайт, DevTools → Console: ошибок `Refused to load` быть не должно.

### 3. Один источник правды для заголовков (1 ч)

Заголовки живут в двух местах: `render.yaml` (Render) и `nginx/site.conf` (образ). Скрипт `tools/check_headers.py` в CI сверяет их и валит сборку, если политика разошлась или в CSP появились `*`, `'unsafe-eval'` или `http:`:

```bash
python tools/check_headers.py        # OK: 5 заголовков совпадают
```

### 4. Деплой только после зелёного CI (1 ч, по желанию)

Автодеплой Render не ждёт GitHub Actions. Если нужно «сначала CI»: Render → **Settings → Build & Deploy → Auto-Deploy: After CI Checks Pass** или выключить автодеплой, сохранить deploy hook в секрет `RENDER_DEPLOY_HOOK` и добавить джоб:

```yaml
  deploy:
    needs: [lint, build]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - env:
          HOOK: ${{ secrets.RENDER_DEPLOY_HOOK }}
        run: curl -fsS -o /dev/null -X POST "$HOOK"
```

### 5. Учебный откат (30 мин)

В Dashboard Render откройте **Events**, найдите прошлый успешный деплой и прочитайте, что делает **Rollback**. Запишите в `notes/runbook-rollback.md`: когда откатывать, как вернуть автодеплой, почему после отката нужен fix-коммит.

!!! warning "Частые ошибки"
    - **CSP «на глаз» сразу в прод.** Сначала проверка в браузере или `Content-Security-Policy-Report-Only`, затем включение.
    - **`X-Frame-Options` без `frame-ancestors`.** Современный способ — директива CSP, старый заголовок оставляют для старых браузеров.
    - **Долгий кэш для файлов без хеша в имени.** `Cache-Control: max-age=604800` на `/assets/*` оставит у людей старый `game.js` на неделю. В курсе долгий кэш только для шрифтов.
    - **Откат базы вместе с кодом.** Миграцию, которая удаляет колонку, откатить нельзя. Делайте миграции обратно совместимыми: expand → migrate → contract.

## Квиз

<div class="dp-quiz" data-quiz="m7-07"></div>

## На собеседовании

??? question "Как сделать zero-downtime деплой?"
    **Хороший ответ.** Новую версию поднимают рядом со старой и переключают трафик, только когда она здорова: rolling update с readiness-пробами в Kubernetes (`maxUnavailable: 0`), blue-green через балансировщик или canary. Нужны health checks, graceful shutdown (обработка SIGTERM, дожать текущие запросы), обратно совместимые миграции базы и одинаковая работа двух версий одновременно. Статический сайт на Render или CDN публикуется атомарно: старая версия отдаётся, пока новая не собрана.

??? question "Blue-green vs canary: чем отличаются по стоимости и риску?"
    **Хороший ответ.** Blue-green держит две полные среды — дороже по ресурсам, но переключение и откат мгновенные и целиком. Риск: если ошибка проявляется только под нагрузкой, её увидят сразу все пользователи. Canary выкатывает на 1–5–25 % трафика с наблюдением за метриками: дешевле по ресурсам и ограничивает радиус поражения, но нужен развитый мониторинг, автоматический анализ и управление трафиком, а выкатка дольше.

??? question "Как откатить релиз, в составе которого была миграция базы?"
    **Хороший ответ.** Заранее проектировать миграции обратно совместимыми (expand/contract): сначала добавить новые колонки и писать в обе, потом переключить чтение, удалять старое — отдельным релизом позже. Тогда откат кода не требует отката схемы. Если миграция разрушающая — откат только через восстановление из бэкапа с потерей данных, поэтому перед ней бэкап и проверка восстановления (M5). Для кода — откат на прошлый образ по digest.

<div class="dp-done" data-id="m7-07"></div>

**Источники:** [Render: Deploy hooks](https://render.com/docs/deploy-hooks), [Render: Rollbacks](https://render.com/docs/rollbacks), [Render: заголовки static site](https://render.com/docs/static-site-headers), [Render: Blueprint spec](https://render.com/docs/blueprint-spec), [MDN: Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), [OWASP Secure Headers](https://owasp.org/www-project-secure-headers/), [Martin Fowler: Blue-green](https://martinfowler.com/bliki/BlueGreenDeployment.html), [Canary release](https://martinfowler.com/bliki/CanaryRelease.html).
