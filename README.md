# devops-path

[![CI](https://github.com/arsjulvorob8888/devops-path/actions/workflows/ci.yml/badge.svg)](https://github.com/arsjulvorob8888/devops-path/actions/workflows/ci.yml)
![MkDocs Material](https://img.shields.io/badge/MkDocs-Material-4f46e5)
![Render](https://img.shields.io/badge/hosting-Render%20static-46e3b7)

**Интерактивный курс DevOps с нуля до junior — и одновременно мой DevOps-проект.** Я пишу курс и сам строю его инфраструктуру по ходу обучения: каждый модуль добавляет в этот репозиторий настоящий слой — CI/CD, Docker, Terraform в Cloud.ru, Ansible, Kubernetes, мониторинг.

🔗 Сайт: **https://devops-path-f3e3.onrender.com** (Render Static Site, автодеплой из `main`)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/arsjulvorob8888/devops-path)

Свой сайт и своего наставника поднимайте из **форка**, по шагам в [SETUP.md](SETUP.md): в Render это **New → Blueprint** и ваш репозиторий, тогда автодеплой идёт из вашей копии. Кнопка выше — быстрый вход в этот репозиторий, а не единственный шаг: с URL апстрима чужой аккаунт не должен получать каждый коммит отсюда.

## Для работодателя: что здесь сделано

| Слой | Что сделано | Модуль |
|---|---|---|
| Сайт | MkDocs Material, светлая тема «Сетка +» и тёмная, свои шрифты без CDN, поиск, схемы mermaid (грузятся только на страницах со схемами) | ✅ M0 |
| Интерактив | XP, ранги, карта навыков, 102 квиза / 601 вопрос из JSON, мини-игры (chmod, подсети, «Угадай команду», «Что выведет?»), прогресс в localStorage | ✅ M0–M10 |
| Контент | 14 модулей M0–M13: уроки, лабы, квесты-инциденты, вопросы собеседований с разбором | ✅ M0–M13 |
| Тренажёры | 53 внешних интерактивных сервиса, в том числе российские (`tools/trainers.json`) | ✅ |
| Проверки | `tools/check_content.py` (квизы, модули, тренажёры, шрифты и иконки), `tools/verify_predict.py`, `mkdocs build --strict` | ✅ M0–M2 |
| Nginx / HTTPS | конфиг сайта и заголовки безопасности, совпадение с render.yaml проверяет CI | ✅ M5 |
| Docker | multi-stage образ (сборка → nginx:alpine), `USER nginx`, smoke-тест, trivy | ✅ M6 |
| CI/CD | GitHub Actions из 8 джоб, зеркало пайплайна для GitLab CI, автодеплой на Render, образ в GHCR по тегу | ✅ M7 |
| IaC | Terraform: сеть и ВМ в Cloud.ru Evolution, тесты без облака в CI | ✅ M8 |
| Конфигурация | Ansible-роль web, идемпотентность проверяется в CI | ✅ M9 |
| Kubernetes | Helm-чарт, пробы, Ingress и Gateway API, проверка в kind | ✅ M10 |
| Мониторинг | `/healthz`, blackbox, Prometheus, Grafana, Loki, алерты в Telegram с unit-тестами | ✅ M11 |
| DevSecOps | джоба `security`: gitleaks по всей истории и trivy fs; Dependabot, pre-commit, SECURITY.md | ✅ M12 |
| Документация | архитектура C4, ADR, runbook, постмортемы — [architecture/](architecture/) | ✅ M13 |

## Архитектура

Схемы, путь коммита до прода, окружения, решения и runbook — в [architecture/README.md](architecture/README.md).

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
tools/                проверки контента и данные курса
relay/                реле сигналов наставнику (Node, без зависимостей)
SETUP.md              свой сайт, реле и наставник
.github/workflows/    CI
architecture/         схемы, ADR, runbook, постмортемы
infra/ ansible/       Terraform (Cloud.ru) и Ansible
charts/ k8s/          Helm-чарт и манифесты Kubernetes
monitoring/           Prometheus, Grafana, Loki, Alertmanager
render.yaml           хостинг на Render: сайт и реле
```

## Курс

14 модулей · ~500 часов · 26 недель. Темы и их порядок выбраны по частоте навыков в 325 вакансиях DevOps на hh.ru (срез 30.11.2026): CI/CD 91 %, Linux 88 %, Docker 80 %, Kubernetes 79 %, GitLab CI 65 %, Ansible 64 %.

## Лицензия

Код — MIT, контент — CC BY-SA 4.0. См. [LICENSE](LICENSE).
