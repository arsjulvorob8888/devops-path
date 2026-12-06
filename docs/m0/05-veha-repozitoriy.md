# 5. Веха 1: свой репозиторий

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">🏁 веха проекта · +100 XP</span> <span class="dp-chip">🎤 вопросы: Git, общие</span>

!!! abstract "Цель урока и зачем это в работе"
    **Цель:** твой публичный репозиторий `DevOps-MyPath` на GitHub (и зеркало в GitLab) с README, `.gitignore`, лицензией и первыми коммитами; ты умеешь работать через ветку и Pull Request.
    **Зачем:** на работе никто не пишет прямо в `main`. Каждая правка — ветка → коммиты → push → Pull Request → зелёный CI → слияние. А публичный репозиторий — твоё доказательство опыта для работодателя.

| Этап | Что делаем | Новые команды |
|---|---|---|
| 1 | Пустой репозиторий на GitHub | — (в браузере) |
| 2 | Локальный проект | `git init`, `printf`, `.gitignore`, `code .` |
| 3 | Первый коммит и push | `git add .`, `git remote add`, `git push -u` |
| 4 | Зеркало в GitLab | `git remote set-url --add --push`, `git remote -v` |
| 5 | Ветка и Pull Request | `git switch -c`, `git switch`, `git pull` |
| 6 | Витрина репозитория | — (в браузере) |

Команды из уроков 2 и 3 (`mkdir -p`, `cd`, `git status`, `git add`, `git commit -m`) здесь уже не разбираем — загляни туда, если забыл.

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

Сайт курса живёт в репозитории [arsjulvorob8888/devops-path](https://github.com/arsjulvorob8888/devops-path), адрес сайта — <https://devops-path-f3e3.onrender.com>. Ваш репозиторий практики — `DevOps-MyPath`: в него вы коммитите работу по модулям. Не называйте проект на GitHub и GitLab `devops-path` и не кладите файлы практики в репозиторий курса. Правило: курс — `devops-path`, ваша практика и локальная папка — `DevOps-MyPath`.

На GitHub: **New repository** → имя `DevOps-MyPath` → **Public** → *не* ставьте галочки README, .gitignore и license, мы создадим их сами → **Create repository**.

### Шаг 2. Локальный проект (45 мин)

```bash
mkdir -p ~/projects/DevOps-MyPath && cd ~/projects/DevOps-MyPath
git init
mkdir -p docs notes
printf ".venv/\nsite/\n__pycache__/\n*.tfstate*\n.terraform/\n.env\n" > .gitignore
code .
```

!!! info "Уже создали папку `~/projects/devops-path`"
    Закройте VS Code. Затем:

    ```bash
    cd ~/projects
    mv devops-path DevOps-MyPath
    cd DevOps-MyPath
    git status
    git remote -v
    code .
    ```

    Git и remote от имени папки не зависят.

Что здесь нового:

| Часть | Значение | Объяснение |
|---|---|---|
| `git init` | initialize — «завести» | превращает папку в репозиторий (появляется скрытая `.git`) |
| `mkdir -p docs notes` | две папки сразу | одна команда может создать несколько папок |
| `printf "...\n..." > .gitignore` | **print f**ormatted — «печать по шаблону» | как `echo`, но понимает `\n` — «перенос строки». Получится файл, где каждое имя на своей строке |
| `.gitignore` | «git, не замечай» | список файлов и папок, которые Git не будет добавлять: виртуальное окружение, собранный сайт, секреты (`.env`), состояние Terraform |
| `code .` | открыть VS Code | в текущей папке |

Проверь: `cat .gitignore` покажет 6 строк, первая — `.venv/`.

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

Разберём три новые команды:

| Команда | Что значит | Объяснение |
|---|---|---|
| `git add .` | `.` — «текущая папка и всё внутри» | добавить в индекс все изменения **из той папки, где ты стоишь**. Поэтому сначала `pwd`: ты должен быть в корне проекта |
| `git remote add origin git@github.com:...` | remote — «удалённый», add — «добавить» | запомнить адрес репозитория на GitHub под коротким именем `origin` («источник») |
| `git push -u origin main` | push — «вытолкнуть, отправить» | отправить ветку `main` на `origin`. `-u` / `--set-upstream` — «запомни связь»: дальше в этой ветке хватит просто `git push` |

<div class="dp-scheme">
<p class="dp-scheme__title">Куда уходит коммит</p>
<div class="dp-pipe">
<div class="dp-step dp-c2"><span class="dp-step__cmd">твой компьютер</span><span class="dp-step__what">ветка main с коммитами</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c3"><span class="dp-step__cmd">git push -u origin main</span><span class="dp-step__what">отправить и запомнить связь</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c1"><span class="dp-step__cmd">GitHub (origin)</span><span class="dp-step__what">та же ветка main на сайте</span></div>
</div>
</div>

Ожидаемый вывод `git push` (в конце):

```text
To github.com:<ваш_логин>/DevOps-MyPath.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```

Обновите страницу репозитория: файлы на месте.

### Разбор из практики: первый репозиторий и отклонённый push

Реальная история из урока 5. Локальная папка `~/projects/DevOps-MyPath`, удалённый репозиторий на GitHub — `DevOps-MyPath` (имя `devops-path` уже занято репозиторием самого курса).

#### 1. `git add .` сработала не на весь проект

VS Code и терминал были открыты в `~/projects/DevOps-MyPath/notes`, а не в корне проекта. Точка в `git add .` означает «всё в текущей папке и ниже», а не «весь репозиторий».

```text
~/projects/DevOps-MyPath/notes$ git commit -m "docs: README.md .gitignore b заметки о рынке"
[main (root-commit) 1b3eb95] docs: README.md .gitignore b заметки о рынке
 2 files changed, 27 insertions(+)
 create mode 100644 notes/.gitignore
 create mode 100644 notes/README.md
```

В первый коммит попали только `notes/.gitignore` и `notes/README.md`. Корневых `README.md` и `.gitignore` не было, `docs/market-notes.md` тоже.

Как проверить, из какой папки идёт команда: приглашение терминала (`.../notes$`) и `pwd`. Перед коммитом всегда смотрите `git status`.

#### 2. Повторный коммит ничего не дал

Папку открыли правильно, но Git уже запомнил файлы там, где они лежали:

```text
$ git add .
$ git status
On branch main
nothing to commit, working tree clean
```

`working tree clean` значит: отличий от последнего коммита нет. Новый коммит появится, только если что-то изменить или перенести.

#### 3. Файлы перенесли через `git mv`, не через новый `git add`

```bash
cd ~/projects/DevOps-MyPath
git mv notes/README.md README.md
git mv notes/.gitignore .gitignore
git status
```

```text
Changes to be committed:
        renamed:    notes/.gitignore -> .gitignore
        renamed:    notes/README.md -> README.md
```

`git mv` и перемещает файл на диске, и сразу готовит перенос к коммиту.

Затем в корень добавили `docs/market-notes.md` и сделали второй коммит:

```text
6b4f768 docs: перенести README и .gitignore в корень, добавить заметки о рынке
```

#### 4. На GitHub уже была другая история: LICENSE

Пока работали локально, на пустом GitHub через веб-форму создали файл `LICENSE` (шаблон MIT). Это отдельный корневой коммит `6296fd1` «Add MIT License to the project». Общего предка с локальной историей `1b3eb95` → `6b4f768` у него нет.

#### 5. `git push` отклонён

GitHub отказался принять локальную `main`, потому что на сервере есть коммит, которого нет локально. `git push --force` здесь не используют: он стёр бы LICENSE.

#### 6. Обычный `git pull` не прошёл, нужен был merge двух историй

Первая попытка:

```bash
git pull origin main --allow-unrelated-histories --no-edit
```

```text
fatal: Need to specify how to reconcile divergent branches.
hint: git config pull.rebase false
```

Глобальную настройку `pull.rebase` не меняли. Сработала команда с явным merge:

```bash
git pull origin main --allow-unrelated-histories --no-edit --no-rebase
```

Появился merge-коммит `bae9899` «Merge branch 'main' of github.com:arsjulvorob8888/DevOps-MyPath». Файлы не пересекались: на GitHub был только `LICENSE`, локально его не было.

#### 7. После merge push прошёл

```text
bae9899 Merge branch 'main' of github.com:arsjulvorob8888/DevOps-MyPath
6b4f768 docs: перенести README и .gitignore в корень, добавить заметки о рынке
1b3eb95 docs: README.md .gitignore b заметки о рынке
6296fd1 (origin/main) Add MIT License to the project
```

`origin/main` ещё указывал на `6296fd1`. Локальный `main` уже содержал и этот коммит, и свои, поэтому отправка не затирала лицензию.

```bash
git push -u origin main
```

```text
To github.com:arsjulvorob8888/DevOps-MyPath.git
   6296fd1..bae9899  main -> main
Branch 'main' set up to track remote branch 'main' from 'origin'.
```

`-u` запоминает связку с `origin/main`. Дальше достаточно `git push`.

#### 8. Что видно на GitHub после push

В корне: `LICENSE`, `README.md`, `.gitignore`, папка `docs`. Под README появилась метка MIT license. Кнопка Add file стала зелёной: у пустого репозитория её нет, там ссылка «creating a new file».

Папки `notes` на сайте нет. Git не хранит пустые папки. Она появится, когда в ней будет хотя бы один файл.

#### Чек-лист на следующий раз

- Смотрите `pwd` и приглашение терминала, прежде чем `git add .`.
- Перед коммитом — `git status`, перед отправкой — `git remote -v`.
- `nothing to commit, working tree clean` не значит, что файлы лежат там, где нужно.
- Файл не в той папке — `git mv`, а не новый файл и не `git add` поверх.
- `! [rejected] ... (fetch first)` — сначала `git fetch` и посмотреть, что на сервере. Не `git push --force`.
- Две истории без общего начала — `git pull ... --allow-unrelated-histories --no-rebase`, если файлы не пересекаются.
- Пустая папка на GitHub не появится.

### Шаг 4. Зеркало в GitLab (30 мин)

Создайте на GitLab пустой публичный проект `DevOps-MyPath` (без README). Не ставьте «Initialize repository with a README», Visibility — Public. В адресе GitLab будет slug строчными из поля Project slug: для имени `DevOps-MyPath` это `devops-mypath`, его и подставьте вместо `<slug>`. Затем добавьте второй адрес для push, чтобы каждый `git push` уходил в оба сервиса:

```bash
git remote set-url --add --push origin git@github.com:<ваш_логин>/DevOps-MyPath.git
git remote set-url --add --push origin git@gitlab.com:<ваш_логин>/<slug>.git
git remote -v        # fetch — GitHub, push — оба
git push
```

### Разбор из практики: зеркало в GitLab и снова `fetch first`

Продолжение той же истории, 01.12.2026, вечер МСК. Задача шага 4: пустой публичный проект GitLab и `git push` сразу в GitHub и GitLab.

#### 1. Какой проект создавать в GitLab

Имя проекта `DevOps-MyPath`. В форме GitLab видно:

- **Project slug** становится `devops-mypath` (строчными). Адрес репозитория — `git@gitlab.com:<логин>/devops-mypath.git`, даже если название с заглавными буквами.
- **Visibility** нужен Public. Private работодатель не увидит.
- Галочку **Initialize repository with a README** снять. Иначе GitLab сразу создаст свой первый коммит, и при push снова будут две истории без общего начала, как с LICENSE на GitHub.
- Deployment target и SAST не нужны.

Жёлтое предупреждение GitLab про пароль или personal access token относится только к HTTPS. Push по SSH (`git@gitlab.com:...`) его не требует. `ssh -T` к GitLab к этому моменту уже проходил.

После Create project страница писала «The repository for this project is empty».

#### 2. Два адреса для push у одного `origin`

Fetch по-прежнему только с GitHub. Для push добавили оба адреса:

```bash
git remote set-url --add --push origin git@github.com:arsjulvorob8888/DevOps-MyPath.git
git remote set-url --add --push origin git@gitlab.com:arsjulvorob/devops-mypath.git
git remote -v
```

```text
origin  git@github.com:arsjulvorob8888/DevOps-MyPath.git (fetch)
origin  git@github.com:arsjulvorob8888/DevOps-MyPath.git (push)
origin  git@gitlab.com:arsjulvorob/devops-mypath.git (push)
```

Важно добавить **оба** push-адреса. Если добавить только GitLab, Git перестанет пушить на GitHub: когда у remote заданы отдельные push URL, для push используются только они.

Логин GitLab здесь `arsjulvorob`, логин GitHub `arsjulvorob8888`. Это разные сайты, совпадать они не обязаны.

#### 3. Один `git push` пошёл в два места, GitHub отказал

```text
git push origin main
To github.com:arsjulvorob8888/DevOps-MyPath.git
 ! [rejected]        main -> main (fetch first)
error: failed to push some refs to 'github.com:arsjulvorob8888/DevOps-MyPath.git'
hint: Updates were rejected because the remote contains work that you do
hint: not have locally.
```

Git всё равно отправил ту же `main` в GitLab. В 18:46 МСК GitLab создал ветку `main` с четырьмя коммитами до `bae9899`. Отказ одного адреса не откатывает успешный push на другой.

#### 4. Почему GitHub отказал: правка README в браузере

Это **не** случай с LICENSE. Истории связанные.

В 16:10 МСК на GitHub в браузере изменили `README.md`, коммит `f0354d1` «Update README.md», родитель — `bae9899`. Заголовок стал `# DevOps-MyPath`. Локально `main` всё ещё была на `bae9899`, этого коммита не было. Поэтому `fetch first`.

`git push --force` не нужен: он затёр бы правку README.

#### 5. Забрать коммит с GitHub, затем дослать в GitLab

`git pull`/`git fetch` идут по адресу **fetch**, то есть только на GitHub. GitLab как источник не используется.

```bash
git pull origin main --no-rebase
```

```text
From github.com:arsjulvorob8888/DevOps-MyPath
 * branch            main       -> FETCH_HEAD
   bae9899..f0354d1  main       -> origin/main
Updating bae9899..f0354d1
Fast-forward
 README.md | 5 +++--
 1 file changed, 3 insertions(+), 2 deletions(-)
```

`Fast-forward` значит: на сервере просто есть новые коммиты поверх наших, ветки не расходились. Merge-коммит не создаётся. `--allow-unrelated-histories` здесь не нужен.

Потом снова:

```bash
git push origin main
```

GitHub ответил `Everything up-to-date`. GitLab в 18:48 МСК принял `bae9899..f0354d1  main -> main`. После этого на `main` в обоих сервисах одни и те же 5 коммитов, README начинается с `# DevOps-MyPath`.

#### Чем этот отказ отличается от отказа с LICENSE

| | LICENSE утром | README вечером |
|---|---|---|
| Что было на GitHub | отдельный корневой коммит `6296fd1`, общего предка нет | коммит `f0354d1` поверх уже общего `bae9899` |
| Сообщение | rejected, нужны несвязанные истории | `fetch first` |
| Что сделать | `git pull origin main --allow-unrelated-histories --no-edit --no-rebase`, появится merge | `git pull origin main --no-rebase`, будет `Fast-forward` |
| Force | нет | нет |

#### Чек-лист

- В GitLab: пустой проект, без README, slug смотреть в форме, push по SSH.
- После `git remote set-url --add --push` проверить `git remote -v`: fetch — GitHub, push — GitHub и GitLab.
- `! [rejected] ... (fetch first)`: сначала `git fetch` / `git log origin/main`, понять, какой коммит на сервере. Не `--force`.
- Связанная история, сервер впереди — `git pull --no-rebase`, ждать `Fast-forward`.
- Несвязанная история — `--allow-unrelated-histories --no-rebase`, будет merge.
- Один `origin` с двумя push URL может успешно запушить на один сервис и получить отказ на другом. Проверяйте оба вывода и обе веб-страницы.

### Push, `-u` и `origin` по порядку

Пока репозиторий свежий, легко запутаться: когда писать просто `git push`, когда добавлять `-u`, и зачем в команде `origin`. Разберём по шагам.

**1. Что такое `origin`.** Это короткое имя для адреса удалённого репозитория, как ярлык на рабочем столе вместо длинного пути к программе. Посмотреть, что за ним стоит:

```bash
git remote -v
```

У одного `origin` может быть несколько адресов для отправки. Тогда в выводе будет одна строка `fetch` (обычно GitHub) и две строки `push` (GitHub и GitLab). В этом случае `git push origin` отправляет сразу на оба сервера. Настройка — как в шаге 4: сначала добавьте и сам адрес GitHub, и адрес GitLab.

```bash
git remote set-url --add --push origin git@github.com:<ваш_логин>/DevOps-MyPath.git
git remote set-url --add --push origin git@gitlab.com:<ваш_логин>/<slug>.git
```

Важно добавить **оба** push-адреса. Если указать только GitLab, Git перестанет пушить на GitHub: когда у remote заданы отдельные push URL, для push используются только они.

**2. Полная форма команды.** `git push origin имя_ветки` — «отправь на `origin` эту ветку». Здесь Git ничего не угадывает: вы говорите и куда, и что.

**3. Первый push новой ветки.**

```bash
git push -u origin имя_ветки
```

Флаг `-u` — это коротко от `--set-upstream`. Он значит «запомни эту пару»: моя локальная ветка теперь связана с одноимённой веткой на `origin`. Один раз сказали полностью, дальше Git помнит сам.

**4. Все следующие push в этой ветке.** Достаточно `git push`. Git помнит, куда отправлять. Если ветка уже в Pull Request, после нового push страница PR обновится сама.

**5. Если забыть `-u` на новой ветке.** Просто `git push` выдаст ошибку вроде `The current branch имя_ветки has no upstream branch` и сам подскажет команду с `--set-upstream`. Это то же самое, что `-u`.

**Ветка и Pull Request — как работают на самом деле.** Ветка — черновик рядом с чистовиком `main`. В черновике можно ошибаться: `main` не пострадает. Pull Request (PR, «просьба забрать изменения») — заявка на сайте: «перенеси мой черновик в чистовик». CI (автоматическая проверка) прогоняет линтеры и тесты, и только потом ветку вливают (Merge).

<div class="dp-scheme">
<p class="dp-scheme__title">Путь одной правки</p>
<div class="dp-pipe">
<div class="dp-step dp-c0"><span class="dp-step__cmd">git switch -c notes/m1-01</span><span class="dp-step__what">создать ветку и перейти в неё</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c2"><span class="dp-step__cmd">git add + git commit</span><span class="dp-step__what">коммиты в ветке</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c3"><span class="dp-step__cmd">git push -u origin notes/m1-01</span><span class="dp-step__what">ветка на GitHub</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c1"><span class="dp-step__cmd">PR → CI ✅ → Merge</span><span class="dp-step__what">на сайте GitHub</span></div>
<div class="dp-arrow">→</div>
<div class="dp-step dp-c5"><span class="dp-step__cmd">git switch main && git pull</span><span class="dp-step__what">свежий main у себя</span></div>
</div>
</div>

| Команда | Что значит | Объяснение |
|---|---|---|
| `git switch -c notes/m1-01` | switch — «переключиться»; `-c` / `--create` — «создать» | создать ветку `notes/m1-01` и сразу перейти в неё |
| `git switch main` | переключиться | вернуться на ветку `main` |
| `git switch -` | `-` — «туда, где был до этого» | как кнопка «назад» между двумя ветками |
| `git branch` | branch — «ветка» | список веток; текущая отмечена `*` |
| `git pull origin main` | pull — «вытянуть» | забрать новые коммиты `main` с GitHub к себе |

Ожидаемый вывод `git switch -c notes/m1-01`: `Switched to a new branch 'notes/m1-01'`. А `git status` первой строкой покажет `On branch notes/m1-01` — так всегда видно, в какой ты ветке.

PR открывают на сайте: после `git push` GitHub показывает жёлтую плашку **Compare & pull request** — нажми её, проверь заголовок и описание, нажми **Create pull request**. Когда проверки CI зелёные — **Merge pull request**.

**6. `main` после слияния PR.** В `main` напрямую не коммитьте: работу делайте в отдельной ветке и вливайте через PR. Когда PR принят, подтяните обновлённый `main` и отправьте его, чтобы зеркало GitLab догнало GitHub:

```bash
git switch main && git pull origin main && git push origin main
```

Здесь `origin` пишем явно, чтобы было видно, откуда забираем и куда отправляем. Первый раз ветку `main` вы уже отправили в шаге 3, когда репозиторий только создавался.

#### Шпаргалка

```bash
git push -u origin имя_ветки          # новая ветка, первый раз
git push                              # та же ветка, дальше
git switch main && git pull origin main && git push origin main   # после слияния PR
```

!!! warning "Флаг `--force`"
    `--force` перезаписывает историю на сервере. В `main` он обычно запрещён правилом защиты ветки. Если без перезаписи не обойтись (и это не `main`), используйте `--force-with-lease`: Git откажет, если на сервере появились чужие коммиты, которых вы не видели.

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

**Мини-тест.** Ты создал ветку `notes/m1-01` и сделал в ней коммит. Какая команда отправит её на GitHub в первый раз и запомнит связь?

- А) `git push`
- Б) `git push -u origin notes/m1-01`
- В) `git commit -u origin notes/m1-01`

??? success "Ответ"
    **Б.** `-u` / `--set-upstream` запоминает связь, `origin` — куда, `notes/m1-01` — какую ветку. Просто `git push` для новой ветки выдаст ошибку `has no upstream branch`. У `git commit` флага `-u` с таким смыслом нет.

!!! tip "Главное запомнить"
    `git init` — завести репозиторий, `.gitignore` — что не добавлять. `git remote add origin адрес` — запомнить GitHub, `git push -u origin ветка` — первая отправка, дальше `git push`. Работа — в ветке (`git switch -c`), в `main` — только через PR. После слияния: `git switch main && git pull origin main && git push origin main`.

!!! example "Практическое задание из работы (30 мин)"
    Обнови README так, как это делают на работе — через ветку и PR. Создай ветку `docs/readme-status`, допиши в `README.md` строку «**Сейчас изучаю:** M1 · Linux», закоммить (`docs: статус обучения в README`), отправь с `-u`, открой PR и влей его. Ожидаемый результат: в `main` на GitHub README со строкой статуса, а после `git switch main && git pull origin main && git push origin main` то же видно в GitLab.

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
