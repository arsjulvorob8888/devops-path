# Архитектура devops-path

Интерактивный курс DevOps: статический сайт на MkDocs Material, который автор строит и эксплуатирует как DevOps-проект. Документ отвечает на вопросы «из чего состоит», «как код попадает в прод», «сколько стоит» и «как узнаём о проблемах». Решения — в [adr/](adr/), действия дежурного — в [runbook.md](runbook.md), разборы — в [postmortems/](postmortems/).

## Контекст (C4, уровень 1)

```mermaid
flowchart LR
  U(["читатель курса"]) -->|"читает уроки, проходит квизы"| S["devops-path"]
  A(["автор"]) -->|"пишет уроки, код, инфраструктуру"| S
  S -->|"исходники, CI"| GH["GitHub"]
  S -->|"хостинг"| R["Render"]
  S -.->|"лабы: ВМ, сеть"| C["Cloud.ru Evolution"]
  S -->|"алерты"| T["Telegram"]
```

## Контейнеры (C4, уровень 2)

```mermaid
flowchart TB
  U(["читатель"]) -->|"HTTPS"| R["Render Static: сайт + заголовки CSP"]
  A(["автор"]) -->|"git push / PR"| GH["GitHub: репозиторий"]
  GH --> CI["GitHub Actions: 8 джоб"]
  CI -->|"main → автодеплой"| R
  CI -->|"тег v* → образ"| GHCR["GHCR: nginx:alpine + сайт, USER nginx"]
  GHCR --> K["kind / k3s: Helm-чарт charts/devops-path"]
  GHCR --> VM["ВМ Cloud.ru: Docker"]
  TF["infra/: Terraform, провайдер cloudru"] -.->|"создать и удалить"| VM
  AN["ansible/: роль web"] -.->|"настроить"| VM
  M["monitoring/: Prometheus, blackbox, Grafana, Loki, Alertmanager"] -->|"проверки /healthz и прода"| R
  M --> T(["Telegram"])
```

Прогресс читателя (XP, квизы, тренажёры) хранится в `localStorage` браузера — серверной части пока нет (см. [ADR-0003](adr/0003-backend-for-gamification.md)).

## Путь коммита до прода

| Шаг | Что проверяет | Где |
|---|---|---|
| pre-commit | секреты в коммите (gitleaks) | ноутбук |
| lint | actionlint, yamllint, совпадение заголовков render.yaml и nginx | CI |
| build | квизы и модули (`tools/check_content.py`), ответы мини-игр (`tools/verify_predict.py`), `mkdocs build --strict` | CI |
| security | gitleaks по всей истории, `trivy fs`: зависимости, секреты, IaC | CI |
| terraform | fmt, validate, test без облака | CI |
| ansible | ansible-lint, роль на двух контейнерах, идемпотентность | CI |
| kubernetes | helm lint, kind, чарт сайта, Ingress и Gateway API | CI |
| monitoring | promtool, amtool, стек в Compose, алерт `SiteDown` | CI |
| image | сборка, smoke-тест `/healthz`, `trivy image`; по тегу — публикация в GHCR | CI |
| Render | сборка и выкладка main | Render |

Время каждой джобы — во вкладке Actions репозитория.

## Окружения

| Окружение | Что | Стоимость |
|---|---|---|
| локально | `mkdocs serve`, Docker, kind, стек мониторинга | 0 ₽ |
| CI | GitHub Actions, публичный репозиторий | 0 ₽ |
| прод | Render Static, бесплатный тариф | 0 ₽ |
| лабы | ВМ и сеть в Cloud.ru Evolution, удаляются после занятия | копейки в час, только во время лаб |

## Безопасность

- Секреты — только вне Git: секреты GitHub, файлы в `.gitignore`, переменные окружения Terraform. Проверка — gitleaks в pre-commit и CI.
- `GITHUB_TOKEN` по умолчанию только читает; запись пакетов — только джобе `image`. Все actions закреплены по SHA, обновления приносит Dependabot.
- Образ: alpine, `USER nginx`, сканирование trivy; заголовки CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy — в render.yaml и nginx (их совпадение проверяет `tools/check_headers.py`).
- Политика — [SECURITY.md](../SECURITY.md), исключения сканеров — [.trivyignore.yaml](../.trivyignore.yaml).

## Наблюдаемость

blackbox-проверки `/healthz` и главной страницы прода, SLO 99,5 % успешных проверок за 30 дней, алерты `SiteDown`, `SiteSlow`, `CertExpiresSoon` в Telegram, дашборд «Сайт devops-path» в Grafana, логи nginx в Loki. Подробно — [monitoring/README.md](../monitoring/README.md).
