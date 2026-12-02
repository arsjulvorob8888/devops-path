# 3. Поиск секретов: gitleaks и pre-commit

<span class="dp-chip">⏱ 3 ч</span> <span class="dp-chip">💸 0 ₽, нужен Docker</span> <span class="dp-chip">🎤 вопросы: как не пустить секрет в Git, как вычистить историю</span>

## Термин

- **gitleaks** — сканер секретов: ищет по регулярным выражениям и энтропии токены GitHub, ключи облаков, приватные ключи, токены Telegram и ещё ~200 видов. Умеет сканировать всю историю Git (`gitleaks git`), каталог (`gitleaks dir`) и только то, что вы сейчас коммитите (`--pre-commit --staged`).
- **pre-commit** — фреймворк Git-хуков: перед каждым коммитом запускает проверки из `.pre-commit-config.yaml` и не даёт закоммитить, если проверка упала.
- **Ложное срабатывание** — gitleaks принял за секрет тестовую строку. Глушат точечно: отпечатком (fingerprint) в `.gitleaksignore` или комментарием `gitleaks:allow` в строке.
- **git filter-repo** — инструмент переписывания истории: удаляет файл или строку из всех коммитов. Замена устаревшего `git filter-branch`.
- **Push protection** — защита GitHub: отклоняет `git push`, если в нём найден известный тип токена. Для публичных репозиториев включена по умолчанию.

!!! example "Аналогия"
    pre-commit — рамка металлоискателя на входе: ловит нож до того, как он попал в здание. gitleaks в CI — камеры внутри: если кто-то прошёл мимо рамки, увидим сразу. filter-repo — генеральная уборка, после которой меняют замки всё равно.

## Зачем

Три линии обороны дешевле одной дорогой: хук на ноутбуке ловит 95 % случаев за секунду, CI ловит тех, у кого хука нет, push protection GitHub — известные форматы токенов. На собеседовании ответ «у нас gitleaks в pre-commit и в CI» звучит как опыт, а не теория.

## Схема

```mermaid
sequenceDiagram
  participant D as Разработчик
  participant H as pre-commit: gitleaks
  participant G as GitHub: push protection
  participant C as CI: gitleaks по всей истории
  D->>H: git commit
  H-->>D: ❌ найден токен — коммит не создан
  D->>H: убрал секрет, git commit
  H-->>D: ✅
  D->>G: git push
  G-->>D: ✅ известных токенов нет
  G->>C: запуск пайплайна
  C-->>D: ✅ no leaks found
```

## Практика (2,5 ч)

### 1. Утечка в песочнице

Токен генерируется случайно в момент запуска — настоящих секретов в уроке нет.

```bash
mkdir -p ~/leak-lab && cd ~/leak-lab && git init -q
echo "print('hi')" > app.py && git add . && git commit -qm "init"
printf 'GITHUB_TOKEN=ghp_%s\n' "$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36)" > .env
git add .env && git commit -qm "add config"
git rm -q .env && git commit -qm "remove secret"     # «удалил же!»

docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.28.0 git /repo --redact -v
# Finding: GITHUB_TOKEN=REDACTED
# RuleID: github-pat   Commit: …   File: .env
# WRN leaks found: 1
```

Файла уже нет, а gitleaks нашёл секрет в истории. `--redact` прячет значение в выводе — так и надо запускать в CI, иначе сканер сам напечатает секрет в публичный лог.

### 2. Чистка истории

В реальности **сначала отзываете токен** (GitHub → Settings → Developer settings → Tokens → Delete). Потом:

```bash
pipx install git-filter-repo          # или pip install --user git-filter-repo
git filter-repo --invert-paths --path .env --force
git log --oneline                     # коммиты с .env исчезли или стали без него
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.28.0 git /repo --redact
# INF no leaks found
```

`filter-repo` меняет хеши всех коммитов после изменения. Для общего репозитория это `git push --force` и просьба ко всем переклонировать. Поэтому так важно не допускать утечек, а не чинить их.

Чтобы убрать не файл, а одну строку, используйте `--replace-text`: файл с правилами вида `ghp_ABC...==>REMOVED`.

### 3. Хук pre-commit

```bash
pipx install pre-commit
cat > .pre-commit-config.yaml <<'YML'
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.28.0
    hooks:
      - id: gitleaks
YML
pre-commit install                     # ставит хук в .git/hooks/pre-commit
printf 'TOKEN=ghp_%s\n' "$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36)" > leak.txt
git add leak.txt && git commit -m "oops"
# Detect hardcoded secrets.................................................Failed
rm leak.txt && git reset -q
```

Хук — локальная настройка, его не будет у того, кто не выполнил `pre-commit install`. Поэтому та же проверка обязана быть в CI (урок 6).

### 4. Ложные срабатывания

Тестовый ключ в документации или фикстуре:

```bash
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.28.0 git /repo --redact \
  --report-path /repo/report.json                       # в отчёте есть Fingerprint
echo "<Fingerprint из отчёта>" >> .gitleaksignore      # формат: commit:file:rule:line
```

Или комментарий в самой строке: `api_key = "test-key-for-docs"  # gitleaks:allow`. Не отключайте правило целиком: завтра по нему придёт настоящий ключ.

### 5. Проверьте свой репозиторий

```bash
cd ~/projects/DevOps-MyPath
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.28.0 git /repo --redact
```

В репозитории курса на 01.12.2026 результат — `no leaks found` по 127 коммитам. Если у вас что-то нашлось — отзыв, чистка, запись в постмортем.

!!! warning "Частые ошибки"
    - **Сканер без `--redact` в публичном CI.** Найденный секрет печатается в лог, который видят все.
    - **`gitleaks dir` вместо `gitleaks git`.** Сканирует только текущие файлы и не видит секрет в истории.
    - **`git commit --no-verify` «на минутку».** Отключает хук. Пусть ловит CI, а `--no-verify` — только с понятной причиной.
    - **Чистка истории без отзыва.** Копия могла уйти в форки, кэш GitHub и чужие клоны.

## Квиз

<div class="dp-quiz" data-quiz="m12-03"></div>

## На собеседовании

??? question "Как не допустить попадания секретов в репозиторий?"
    **Хороший ответ.** Несколько слоёв: `.gitignore` для `.env` и ключей; pre-commit хук с gitleaks или detect-secrets у каждого разработчика; та же проверка в CI по всей истории, чтобы поймать тех, у кого хука нет; push protection на стороне GitHub или GitLab; секреты только в хранилищах и переменных CI. Плюс обучение команды и понятная процедура на случай утечки.

??? question "Как удалить секрет из истории Git?"
    **Хороший ответ.** Сначала отозвать секрет — это главное. Затем `git filter-repo --invert-paths --path file` или `--replace-text`, либо BFG Repo-Cleaner; затем `git push --force` во все ветки и теги, попросить команду переклонировать, для GitHub — обратиться в поддержку для очистки кэша и проверить форки. Переписывание меняет хеши коммитов, поэтому согласовывается с командой.

??? question "Чем gitleaks отличается от push protection GitHub?"
    **Хороший ответ.** Push protection работает на сервере и ловит только известные форматы токенов партнёров GitHub в момент push. gitleaks — открытый сканер, его запускают где угодно: локально в хуке до коммита, в CI по всей истории, в GitLab и в любом другом Git. У него свои правила и энтропийный поиск, конфиг и исключения хранятся в репозитории. Хорошо иметь оба.

<div class="dp-done" data-id="m12-03"></div>

**Источники:** [gitleaks](https://github.com/gitleaks/gitleaks), [pre-commit](https://pre-commit.com/), [git filter-repo](https://github.com/newren/git-filter-repo), [GitHub: удаление чувствительных данных](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository), [GitHub: push protection](https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection).
