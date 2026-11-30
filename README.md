# devops-path

[![CI](https://github.com/arsjulvorob8888/devops-path/actions/workflows/ci.yml/badge.svg)](https://github.com/arsjulvorob8888/devops-path/actions/workflows/ci.yml)
![MkDocs Material](https://img.shields.io/badge/MkDocs-Material-4f46e5)
![Render](https://img.shields.io/badge/hosting-Render%20static-46e3b7)

**Интерактивный курс DevOps с нуля до junior — и одновременно мой DevOps-проект.** Я пишу курс и сам строю его инфраструктуру по ходу обучения: каждый модуль добавляет в этот репозиторий настоящий слой — CI/CD, Docker, Terraform в Cloud.ru, Ansible, Kubernetes, мониторинг.

🔗 Сайт: **https://devops-path-f3e3.onrender.com** (Render Static Site, автодеплой из `main`)

## Для работодателя: что здесь сделано

| Слой | Что сделано | Статус |
|---|---|---|
| Сайт | MkDocs Material, русский интерфейс, тёмная/светлая тема, поиск, диаграммы mermaid | ✅ M0 |
| Интерактив | Очки, ранги, карта навыков, квизы из JSON — чистый JS, прогресс в localStorage, без сервера | ✅ M0 |
| Контент | M0 «Старт» (5 уроков) и M1 «Linux» (9 уроков: лаба в Cloud.ru, квест-инцидент), 69 вопросов в квизах | ✅ M0–M1 |
| Мини-игры | «Угадай команду», «Права chmod» — чистый JS, XP за победу | ✅ M1 |
| Тренажёры | 41 внешний интерактивный сервис по темам, блок «Потренируйся» в каждом модуле (`tools/trainers.json`) | ✅ |
| Проверки | `tools/check_content.py`: валидация квизов, модулей и тренажёров; `mkdocs build --strict` | ✅ M0 |
| CI | GitHub Actions: проверка контента → строгая сборка → артефакт | ✅ работает |
| Хостинг | Render Static Site (бесплатно), автодеплой из `main`; `render.yaml` — описание для Blueprint (заголовки безопасности — в M7) | ✅ работает |
| Тесты | pytest для инструментов сборки | ⏳ M2 |
| Nginx / HTTPS | конфиг и заголовки безопасности | ⏳ M5 |
| Docker | multi-stage образ (сборка → nginx), non-root | ⏳ M6 |
| CI/CD | GitLab CI на своём раннере, автодеплой, Lighthouse | ⏳ M7 |
| IaC | Terraform: сеть и ВМ в Cloud.ru Evolution, remote state | ⏳ M8 |
| Конфигурация | Ansible-роли | ⏳ M9 |
| Kubernetes | Helm-чарт, probes, Ingress | ⏳ M10 |
| Мониторинг | `/healthz`, uptime, Prometheus + Grafana, алерты в Telegram | ⏳ M11 |
| DevSecOps | gitleaks, trivy, Dependabot | ⏳ M12 |

## Архитектура (сейчас)

```mermaid
flowchart LR
  Dev[Разработчик: VS Code + WSL2] -- git push --> GH[(GitHub)]
  Dev -- git push --> GL[(GitLab: зеркало)]
  GH -- Actions --> CI[check_content + mkdocs build --strict]
  GH -- автодеплой --> R[Render Static Site]
  R --> U[Студент: браузер, прогресс в localStorage]
```

## Запуск локально

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
make build      # проверка контента + строгая сборка в site/
make serve      # http://127.0.0.1:8000
```

## Структура

```
docs/                 уроки (Markdown), главная, прогресс
docs/assets/js        игровой слой (game.js)
docs/assets/data      квизы и модули (JSON)
tools/                генератор заглушек и проверка контента
.github/workflows/    CI
render.yaml           хостинг на Render
```

## Курс

14 модулей · ~500 часов · 26 недель. Темы и их порядок выбраны по частоте навыков в 325 вакансиях DevOps на hh.ru (срез 30.11.2026): CI/CD 91 %, Linux 88 %, Docker 80 %, Kubernetes 79 %, GitLab CI 65 %, Ansible 64 %.

## Лицензия

Код — MIT, контент — CC BY-SA 4.0. См. [LICENSE](LICENSE).
