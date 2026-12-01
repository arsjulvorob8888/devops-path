# 5. Веха 1: свой репозиторий

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">🏁 веха проекта · +100 XP</span> <span class="dp-chip">🎤 вопросы: Git, общие</span>

## Термин

**Портфолио-репозиторий** — публичный репозиторий, по которому работодатель за 2 минуты понимает, что вы умеете. **README** — его витрина: что это, как устроено, как запустить, что сделали лично вы.

!!! example "Аналогия"
    README — это вывеска и меню ресторана. Гость (рекрутер) не пойдёт на кухню читать рецепты (код), если на входе непонятно, что здесь подают. Хорошая вывеска: название, фото блюд (схема и скриншоты), цены (стек) и часы работы (статус сборки).

## Зачем

В вакансиях почти нет позиций «без опыта». Ваш опыт — это проект, который растёт вместе с курсом: Docker, CI/CD, Terraform, мониторинг. Каждый модуль добавляет в репозиторий настоящий слой. На собеседовании вы показываете ссылку и рассказываете о каждой строке, потому что написали её сами.

## Схема: как растёт проект

```mermaid
flowchart LR
  R[M0<br>репозиторий + README] --> T[M2<br>тесты] --> D[M6<br>Docker] --> C[M7<br>CI/CD + Render]
  C --> I[M8<br>Terraform в Cloud.ru] --> A[M9<br>Ansible] --> K[M10<br>Helm] --> O[M11<br>мониторинг]
```

## Практика

### Шаг 1. Создайте репозиторий на GitHub (15 мин)

Сайт курса живёт в репозитории [arsjulvorob8888/devops-path](https://github.com/arsjulvorob8888/devops-path), адрес сайта — https://devops-path-f3e3.onrender.com. Ваш репозиторий практики — `DevOps-MyPath`: в него вы коммитите работу по модулям. Не называйте проект на GitHub и GitLab `devops-path` и не кладите файлы практики в репозиторий курса. Имя папки на диске может отличаться от имени репозитория: команды ниже остаются в `~/projects/devops-path`, а адрес remote должен быть `DevOps-MyPath`.

На GitHub: **New repository** → имя `DevOps-MyPath` → **Public** → *не* ставьте галочки README, .gitignore и license, мы создадим их сами → **Create repository**.

### Шаг 2. Локальный проект (45 мин)

```bash
mkdir -p ~/projects/devops-path && cd ~/projects/devops-path
git init
mkdir -p docs notes
printf ".venv/\nsite/\n__pycache__/\n*.tfstate*\n.terraform/\n.env\n" > .gitignore
code .
```

В VS Code создайте `README.md` по шаблону ниже и `docs/market-notes.md` со списком навыков из урока 1.

```markdown title="README.md — шаблон"
# DevOps-MyPath

Практика и портфолио по курсу DevOps: слои, которые я добавляю в этот репозиторий сам. Сайт курса — отдельный проект.

**Статус:** M0 — репозиторий и документация. Дальше: CI/CD, Docker, Terraform (Cloud.ru), мониторинг.

## Что здесь будет
| Слой | Технология | Модуль |
|---|---|---|
| Сайт | MkDocs Material | M0 |
| CI/CD | GitHub Actions, GitLab CI | M7 |
| Контейнер | Docker | M6 |
| Инфраструктура | Terraform, Cloud.ru Evolution | M8 |
| Конфигурация | Ansible | M9 |
| Мониторинг | Prometheus, Grafana | M11 |

## Что сделал я
- Настроил рабочее место: WSL2, Git, SSH-ключи (M0)

## Контакты
Telegram / почта
```

Лицензия: на GitHub нажмите **Add file → Create new file**, введите имя `LICENSE` и выберите шаблон **MIT**. Или создайте файл локально.

### Шаг 3. Первый коммит и push (30 мин)

```bash
git add .
git status                     # проверьте, что лишнего нет
git commit -m "docs: README, .gitignore и заметки о рынке"
git remote add origin git@github.com:<ваш_логин>/DevOps-MyPath.git
git push -u origin main
```

Обновите страницу репозитория: файлы на месте.

### Шаг 4. Зеркало в GitLab (30 мин)

Создайте на GitLab пустой публичный проект `DevOps-MyPath` (без README). Затем добавьте второй адрес для push, чтобы каждый `git push` уходил в оба сервиса:

```bash
git remote set-url --add --push origin git@github.com:<ваш_логин>/DevOps-MyPath.git
git remote set-url --add --push origin git@gitlab.com:<ваш_логин>/DevOps-MyPath.git
git remote -v        # fetch — GitHub, push — оба
git push
```

### Шаг 5. Витрина (30 мин)

В правой колонке репозитория нажмите ⚙ у блока **About**:

- в описание впишите «Моя практика по курсу DevOps: CI/CD, Docker, Terraform, мониторинг»;
- добавьте темы (topics): `devops`, `terraform`, `docker`, `ci-cd`, `mkdocs`;
- закрепите репозиторий в профиле (**Customize your pins**).

!!! tip "Бонус: сайт на Render (+50 XP)"
    Сайт курса — статический, и на Render статические сайты бесплатны. В репозитории курса уже лежит `render.yaml`. Подробно публикацию и автодеплой разберём в M7, а сейчас достаточно, чтобы репозиторий был готов.

!!! warning "Частые ошибки"
    - **Пустой README или README из шаблона GitHub.** Рекрутер закроет вкладку.
    - **Один гигантский коммит «initial».** Делайте маленькие осмысленные коммиты, история тоже часть портфолио.
    - **Push по HTTPS с паролем.** GitHub не принимает пароль аккаунта для Git-операций. Используйте SSH-ключ из урока 3.
    - **Приватный репозиторий.** Работодатель его не увидит.

<div class="dp-done" data-id="m0-veha1" data-xp="100" data-label="Веха 1 выполнена"></div>

## Квиз

<div class="dp-quiz" data-quiz="m0-05"></div>

## На собеседовании

??? question "Расскажите о своём проекте."
    **Хороший ответ (структура на 2 минуты).**

    1. Что это и зачем: «репозиторий практики DevOps-MyPath, слои в нём я добавляю сам».
    2. Архитектура: схема из README.
    3. Что сделал лично я: 3–4 факта с цифрами, только реальными.
    4. Сложность, с которой столкнулся, и как решил: возьмите из `notes/`.
    5. Что улучшу дальше.

    На этапе M0 честно говорите: «проект в начале пути, вот план развития».

??? question "Что такое `origin` и `main`?"
    **Хороший ответ.** `origin` — принятое по умолчанию имя удалённого репозитория, это просто псевдоним URL. `main` — имя основной ветки. Раньше по умолчанию была `master`, сейчас GitHub и GitLab создают `main`. Оба имени — соглашения, а не что-то зашитое в Git.

<div class="dp-done" data-id="m0-05"></div>

**Источники:** [GitHub Docs: создание репозитория](https://docs.github.com/ru/repositories/creating-and-managing-repositories/creating-a-new-repository), [git remote](https://git-scm.com/docs/git-remote), [Render: static sites](https://render.com/docs/static-sites).
