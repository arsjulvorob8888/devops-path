# 🎮 Тренажёры

Бесплатные интерактивные сервисы и игры для практики, сгруппированные по темам. В каждом модуле они же собраны в блоке «Потренируйся», где их можно отметить пройденными (+10 XP).

!!! info "Как выбирались"
    Все ссылки проверены 30.11.2026: страницы открываются. Приоритет — бесплатное и без регистрации. Доступность из России проверить напрямую не удалось. Где известны ограничения (HashiCorp, Docker ID), это указано в колонке «Доступ».

## Свои мини-игры курса

| Игра | Что тренирует | Где |
|---|---|---|
| ⌨️ Угадай команду | Команды Linux по описанию задачи | [M1 · урок 3](m1/03-teksty-i-potoki.md) |
| 🔐 Права chmod | Перевод прав rwx ↔ восьмеричные числа | [M1 · урок 4](m1/04-polzovateli-i-prava.md) |
| 💲 Что выведет Bash? | Кавычки, коды возврата, подстановки, pipefail | [M2 · урок 1](m2/01-pervyi-skript.md) |
| 🐍 Что выведет Python? | Типы, ссылки, срезы, JSON, исключения | [M2 · урок 4](m2/04-python-osnovy.md) |
| 🧮 Подсети | CIDR: размер сети, адрес сети, broadcast, «входит ли адрес» | [M3 · урок 2](m3/02-podseti-i-cidr.md) |
| 🌿 Угадай git-команду | Ветки, merge, rebase, revert, reflog, теги | [M4 · урок 2](m4/02-vetki-merge-rebase.md) |
| 🚦 Какой код ответа? | Коды HTTP по симптомам: 403, 502, 504, 413… | [M5 · урок 1](m5/01-nginx-osnovy.md) |
| 🐘 Угадай команду psql/SQL | Метакоманды psql, роли, GRANT, индексы, pg_dump | [M5 · урок 4](m5/04-postgresql-osnovy.md) |
| 🐳 Угадай docker-команду | run, logs, exec, build, тома, сети, compose, tag | [M6 · урок 1](m6/01-konteynery.md) |
| ⚙️ Угадай строку CI | GitHub Actions и GitLab CI: rules, when, extends, needs, permissions | [M7 · урок 5](m7/05-gitlab-ci.md) |
| 🏗 Угадай команду Terraform | init, plan, apply -replace, state, import, fmt, test, workspaces | [M8 · урок 5](m8/05-peremennye-i-cikly.md) |
| 🅰️ Угадай команду Ansible | ping, playbook --check --diff, --limit, теги, galaxy, vault, lint | [M9 · урок 4](m9/04-roli.md) |
| ☸️ Угадай команду kubectl и helm | get, describe, logs, rollout, port-forward, helm upgrade, rollback | [M10 · урок 2](m10/02-pody-i-deployment.md) |

## Linux

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [OverTheWire: Bandit](https://overthewire.org/wargames/bandit/){target=_blank} | Варгейм через SSH: 30+ уровней, на каждом нужно найти пароль к следующему. Файлы, права, поиск, потоки, SSH. | новичок → средний | [M1](m1/index.md), [M3](m3/index.md) | EN · бесплатно, без регистрации |
| [Linux Survival](https://linuxsurvival.com/){target=_blank} | Интерактивный учебник в 4 модулях: навигация, файлы, права, процессы. Ошибиться не страшно. | новичок | [M1](m1/index.md) | EN · бесплатно |
| [Linux Journey](https://linuxjourney.com/){target=_blank} | Короткие уроки с упражнениями и мини-тестами: от командной строки до процессов, пакетов и сети. | новичок | [M1](m1/index.md) | EN · бесплатно |
| [Terminus (MIT)](https://web.mit.edu/mprat/Public/web/Terminus/Web/main.html){target=_blank} | Текстовая игра-квест: ls, cd, mv, cp в волшебном мире. Хороша на первый день. | новичок | [M1](m1/index.md) | EN · бесплатно |
| [bashcrawl](https://gitlab.com/slackermedia/bashcrawl){target=_blank} | «Подземелье» из папок, которое проходят командами терминала. Скачивается и запускается в WSL. | новичок | [M1](m1/index.md) | EN · бесплатно, open source |
| [Command Challenge](https://cmdchallenge.com/){target=_blank} | Задачи «решите одной командой bash»: поиск, сортировка, обработка текста. Проверка автоматическая. | средний | [M1](m1/index.md), [M2](m2/index.md) | EN · бесплатно |
| [SadServers](https://sadservers.com/){target=_blank} | Сломанные серверы в браузере: «не стартует сервис», «кончился диск», «не пускает SSH». Почти настоящие инциденты. | средний → продвинутый | [M1](m1/index.md), [M11](m11/index.md) | EN · есть бесплатные сценарии, нужен аккаунт |
| [explainshell](https://explainshell.com/){target=_blank} | Разбирает любую команду на части и показывает справку из man к каждому флагу. | все уровни | [M1](m1/index.md), [M2](m2/index.md) | EN · бесплатно |
| [Vim Adventures](https://vim-adventures.com/){target=_blank} | Игра, где героя водят клавишами Vim. Нужна, чтобы не застрять в vim на сервере. | новичок | [M1](m1/index.md) | EN · первые уровни бесплатно |

## Linux / Docker / K8s

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Killercoda: Playgrounds](https://killercoda.com/playgrounds){target=_blank} | Готовые Linux-, Docker- и Kubernetes-машины прямо в браузере, плюс сценарии с автопроверкой. | все уровни | [M1](m1/index.md), [M6](m6/index.md), [M10](m10/index.md) | EN · бесплатный тариф, нужен аккаунт |

## Bash / Python

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [ShellCheck](https://www.shellcheck.net/){target=_blank} | Линтер bash-скриптов: вставьте скрипт и получите ошибки с объяснением. | все уровни | [M2](m2/index.md) | EN · бесплатно |
| [Exercism: Bash](https://exercism.org/tracks/bash){target=_blank} | Задачи по bash с автотестами и менторским ревью. | новичок → средний | [M2](m2/index.md) | EN · бесплатно, нужен аккаунт |
| [CheckiO (Python)](https://py.checkio.org/){target=_blank} | Игра-карта с задачами на Python, можно смотреть чужие решения. | новичок → средний | [M2](m2/index.md) | EN · бесплатно, нужен аккаунт |
| [Codewars](https://www.codewars.com/){target=_blank} | Задачи-«каты» с рангами на Python и Bash. | все уровни | [M2](m2/index.md) | EN · бесплатно, нужен аккаунт |
| [Stepik: «Поколение Python» для начинающих](https://stepik.org/course/58852/promo){target=_blank} | Русскоязычный курс с сотнями задач и автопроверкой прямо в браузере: переменные, условия, циклы, строки, списки. | новичок | [M2](m2/index.md) | 🇷🇺 · бесплатно, нужна регистрация |
| [futurecoder](https://futurecoder.io/){target=_blank} | Интерактивный курс Python с нуля: код выполняется в браузере, есть пошаговые подсказки и отладчик. | новичок | [M2](m2/index.md) | EN · бесплатно, без регистрации |
| [Exercism: Python](https://exercism.org/tracks/python){target=_blank} | Задачи с тестами: учит писать код, который проходит тесты, а с ментором — читаемо. Хорошо сочетается с уроком про pytest. | новичок → средний | [M2](m2/index.md) | EN · бесплатно, нужна регистрация |
| [Learn Shell](https://www.learnshell.org/){target=_blank} | Короткие уроки Bash с интерактивным терминалом в браузере: переменные, массивы, условия, циклы, функции. | новичок | [M2](m2/index.md) | EN · бесплатно, без регистрации |

## Регулярные выражения

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [RegexOne](https://regexone.com/){target=_blank} | Интерактивный учебник регулярных выражений по шагам. | новичок | [M1](m1/index.md), [M2](m2/index.md) | EN · бесплатно |
| [Regex Crossword](https://regexcrossword.com/){target=_blank} | Кроссворды, где подсказки — это регулярные выражения. | новичок → средний | [M2](m2/index.md) | EN · бесплатно |
| [regex101](https://regex101.com/){target=_blank} | Песочница: подсвечивает совпадения и объясняет каждую часть выражения. | все уровни | [M1](m1/index.md), [M2](m2/index.md) | EN · бесплатно |

## Сети

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Subnetting Practice](https://subnettingpractice.com/){target=_blank} | Бесконечный генератор задач на подсети: маска, сеть, broadcast, число хостов. | новичок → средний | [M3](m3/index.md), [M8](m8/index.md) | EN · бесплатно |
| [SubnetIPv4](https://subnetipv4.com/){target=_blank} | Тренажёр и шпаргалки по IPv4-подсетям и CIDR. | новичок | [M3](m3/index.md) | EN · бесплатно |
| [Mess With DNS](https://messwithdns.net/){target=_blank} | Вам дают настоящий поддомен: создавайте записи A/CNAME/MX и смотрите, как резолверы ходят по DNS. | новичок → средний | [M3](m3/index.md) | EN · бесплатно |
| [How DNS Works](https://howdns.works/){target=_blank} | Комикс о том, как работает DNS-запрос, от браузера до корневых серверов. | новичок | [M3](m3/index.md) | EN · бесплатно |

## Git

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Learn Git Branching](https://learngitbranching.js.org/?locale=ru_RU){target=_blank} | Визуальная игра: ветки, merge, rebase, cherry-pick, remote. Есть русский язык. | новичок → средний | [M0](m0/index.md), [M4](m4/index.md) | 🇷🇺 · бесплатно |
| [Oh My Git!](https://ohmygit.org/){target=_blank} | Карточная игра о Git с живым репозиторием внутри. Скачивается, работает на Windows. | новичок | [M0](m0/index.md), [M4](m4/index.md) | EN · бесплатно, open source |
| [Visualizing Git](https://git-school.github.io/visualizing-git/){target=_blank} | Вводите команды Git и видите, как меняется граф коммитов. | новичок | [M0](m0/index.md), [M4](m4/index.md) | EN · бесплатно |
| [GitHub Skills](https://skills.github.com/){target=_blank} | Курсы-репозитории: бот проверяет ваши PR и Actions прямо на GitHub. | новичок → средний | [M4](m4/index.md), [M7](m7/index.md) | EN · бесплатно, нужен GitHub |

## Nginx

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [nginx playground](https://nginx-playground.wizardzines.com/){target=_blank} | Песочница Джулии Эванс: пишете конфиг nginx и сразу отправляете к нему curl-запросы в браузере. | новичок → средний | [M5](m5/index.md) | EN · бесплатно, без регистрации |

## SQL

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [SQL Academy](https://sql-academy.org/ru){target=_blank} | Интерактивный курс и тренажёр SQL на русском, с проверкой запросов. | новичок → средний | [M5](m5/index.md) | 🇷🇺 · бесплатно (есть платные функции) |
| [SQL-EX](https://www.sql-ex.ru/){target=_blank} | Классический русский тренажёр SQL: сотни задач с рейтингом. | средний | [M5](m5/index.md) | 🇷🇺 · бесплатно |
| [SQLBolt](https://sqlbolt.com/){target=_blank} | Короткие интерактивные уроки SQL с упражнениями. | новичок | [M5](m5/index.md) | EN · бесплатно |
| [SQL Murder Mystery](https://mystery.knightlab.com/){target=_blank} | Детектив: раскройте убийство SQL-запросами к базе полиции. | новичок → средний | [M5](m5/index.md) | EN · бесплатно |

## Docker / K8s

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Play with Docker](https://labs.play-with-docker.com/){target=_blank} | Бесплатные Docker-хосты в браузере на 4 часа. К ним есть уроки на training.play-with-docker.com. | новичок → средний | [M6](m6/index.md) | EN · бесплатно, нужен Docker ID; из РФ возможны ограничения |
| [iximiuz Labs](https://labs.iximiuz.com/){target=_blank} | Задачи и песочницы по Linux, контейнерам и Kubernetes с автопроверкой; глубоко «под капотом». | средний → продвинутый | [M6](m6/index.md), [M10](m10/index.md) | EN · бесплатный тариф, нужен аккаунт |
| [Play with Kubernetes](https://labs.play-with-k8s.com/){target=_blank} | Временный кластер Kubernetes в браузере. | средний | [M10](m10/index.md) | EN · бесплатно, нужен Docker ID или GitHub |
| [Killercoda: CKA](https://killercoda.com/killer-shell-cka){target=_blank} | Сценарии в стиле экзамена CKA с автопроверкой. | средний → продвинутый | [M10](m10/index.md) | EN · бесплатно, нужен аккаунт |

## YAML / JSON

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [YAML Lint](https://www.yamllint.com/){target=_blank} | Проверка и форматирование YAML: удобно для пайплайнов, Ansible и манифестов. | все уровни | [M7](m7/index.md), [M9](m9/index.md), [M10](m10/index.md) | EN · бесплатно |
| [JSONPath Finder](https://jsonpathfinder.com/){target=_blank} | Кликаете по JSON и получаете путь к значению. Пригодится для jq и kubectl -o jsonpath. | новичок | [M2](m2/index.md), [M10](m10/index.md) | EN · бесплатно |

## Ansible

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Killercoda: Ansible Labs](https://killercoda.com/het-tanis/course/Ansible-Labs){target=_blank} | Лабы ProLUG в браузере: готовые машины для плейбуков и ролей, ничего ставить не нужно. | новичок → средний | [M9](m9/index.md) | EN · бесплатно, нужен аккаунт |

## Terraform

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Killercoda: Terraform](https://killercoda.com/terraform){target=_blank} | Сценарии Terraform в браузере, без установки. | новичок → средний | [M8](m8/index.md) | EN · бесплатно, нужен аккаунт |
| [HashiCorp Tutorials](https://developer.hashicorp.com/terraform/tutorials){target=_blank} | Официальные пошаговые уроки Terraform. | новичок → средний | [M8](m8/index.md) | EN · бесплатно; из РФ сайт и загрузки HashiCorp могут быть недоступны |

## Мониторинг

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [Grafana Play](https://play.grafana.org/){target=_blank} | Публичная Grafana с готовыми дашбордами: можно смотреть, как они устроены. | новичок | [M11](m11/index.md) | EN · бесплатно |
| [Prometheus Demo](https://prometheus.demo.prometheus.io/){target=_blank} | Официальный демо-Prometheus: пишите PromQL-запросы к живым метрикам. | новичок → средний | [M11](m11/index.md) | EN · бесплатно |

## Безопасность

| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |
|---|---|---|---|---|
| [picoCTF](https://picoctf.org/){target=_blank} | Учебные CTF-задачи: веб, криптография, форензика, Linux. | новичок → средний | [M12](m12/index.md) | EN · бесплатно, нужен аккаунт |
| [OverTheWire: Natas](https://overthewire.org/wargames/natas/){target=_blank} | Варгейм по веб-безопасности: уязвимости сайтов по уровням. | средний | [M12](m12/index.md) | EN · бесплатно |
