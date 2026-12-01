# 2. GitHub Actions: workflow, матрица, кэш, артефакты

<span class="dp-chip">⏱ 7 ч</span> <span class="dp-chip">💸 0 ₽ (публичный репозиторий)</span> <span class="dp-chip">🎤 вопросы: как ускорить пайплайн, стадии</span>

## Термин

- **Workflow** — YAML-файл в `.github/workflows/`. В нём `on:` (когда запускать), `jobs:` (что делать) и `permissions:` (что разрешено токену).
- **Триггеры**: `push`, `pull_request`, `workflow_dispatch` (кнопка Run workflow), `schedule` (cron в UTC), `release`, `push: tags: ["v*"]`.
- **Job** выполняется на отдельной чистой ВМ раннера (`runs-on: ubuntu-latest`). Джобы идут параллельно, порядок задаёт `needs:`.
- **Step** — либо `run:` (команда shell), либо `uses:` (готовое action, например `actions/checkout`).
- **Матрица** (`strategy.matrix`) запускает один джоб с разными параметрами: версии Python, ОС.
- **Кэш** (`actions/cache` или `cache: pip` в `setup-python`) сохраняет зависимости между запусками по ключу, обычно хешу файла зависимостей. Кэш — ускорение, а не хранилище: может пропасть в любой момент.
- **Артефакт** (`actions/upload-artifact`) — результат джоба, который можно скачать или передать дальше. Кэш — «для скорости», артефакт — «для результата».
- **Контексты и выражения**: `${{ github.ref }}`, `${{ secrets.X }}`, условия `if: github.ref == 'refs/heads/main'`.

!!! example "Аналогия"
    Workflow — рецепт, job — отдельный повар со своей чистой плитой, step — шаг рецепта. Кэш — заготовки в холодильнике: есть — быстрее, нет — сварят заново. Артефакт — готовое блюдо, которое передают на раздачу.

## Зачем

Сайт курса уже проверяется в GitHub Actions. Чтобы на собеседовании отвечать про «ускорение пайплайна с 30 до 5 минут», нужно руками попробовать кэш, параллельные джобы, матрицу и отмену устаревших запусков.

## Схема

```mermaid
flowchart TB
  E["событие: push в main"] --> W["workflow CI"]
  W --> J1["job lint<br/>runner 1"]
  W --> J2["job build<br/>runner 2"]
  J2 --> C[("кэш pip<br/>ключ = хеш requirements.txt")]
  J2 --> A[("артефакт site/")]
  J1 --> J3["job image<br/>needs: lint, build"]
  J2 --> J3
```

## Практика (6 ч)

### 1. actionlint локально (30 мин)

```bash
# в WSL2: скачать бинарник actionlint и проверить workflow до push
bash <(curl -sSL https://raw.githubusercontent.com/rhysd/actionlint/main/scripts/download-actionlint.bash)
./actionlint -color            # из корня репозитория
```

actionlint проверяет синтаксис, `needs`, выражения и прогоняет shellcheck по `run:`. Ошибки в workflow без него видны только после push.

### 2. Учебный репозиторий с матрицей (2 ч)

Создайте репозиторий `ci-lab` с файлом `calc.py` (функция `add(a, b)`) и тестом `tests/test_calc.py` на `unittest`. Workflow:

```yaml
name: tests
on:
  push:
  pull_request:
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: tests-${{ github.ref }}
  cancel-in-progress: true        # новый push отменяет старый запуск той же ветки
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        python: ["3.11", "3.12", "3.13"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: python -m unittest discover -s tests -v
```

Проверьте: три параллельных джоба, `fail-fast: false` не останавливает остальные при падении одного.

### 3. Кэш и артефакты (1,5 ч)

Добавьте в `setup-python` строку `cache: pip` и файл `requirements.txt` с любой библиотекой. Сравните время шага установки в первом и втором запуске. Сохраните отчёт: `python -m unittest ... 2> report.txt` и `actions/upload-artifact` с `retention-days: 7`. Скачайте артефакт со страницы запуска.

### 4. Линтеры в CI сайта курса (2 ч)

В репозитории DevOps-MyPath добавьте джоб `lint` параллельно `build` (так сделано в CI курса — см. `.github/workflows/ci.yml`):

```yaml
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: actionlint
        run: docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.12 -color
      - name: yamllint
        run: pipx run yamllint==1.38.0 -c .yamllint.yml .github render.yaml
```

Файл `.yamllint.yml`: `extends: relaxed` и отключённое правило `line-length`. Откройте PR и убедитесь, что оба джоба зелёные.

!!! warning "Частые ошибки"
    - **`if: github.ref == 'main'`.** В `github.ref` полное имя: `refs/heads/main`. Короткое имя — в `github.ref_name`.
    - **Отступы в YAML.** `steps` внутри job, `with` внутри step. Проверяйте actionlint до push.
    - **Кэш как хранилище.** Неиспользуемый кэш удаляется через 7 дней, общий лимит репозитория — 10 ГБ. То, что нужно сохранить, кладите в артефакт.
    - **`cron` по Москве.** `schedule` работает в UTC: `0 6 * * *` — это 09:00 МСК.
    - **Нет `permissions:`.** Тогда токен получает права по умолчанию из настроек репозитория. Пишите минимум явно: `contents: read`.

## Квиз

<div class="dp-quiz" data-quiz="m7-02"></div>

## На собеседовании

??? question "Какие механизмы и практики могут ускорить выполнение CI/CD пайплайна?"
    **Хороший ответ.** Кэш зависимостей по хешу lock-файла. Кэш слоёв Docker (`cache-from/cache-to`, `type=gha` или реестр). Параллельные джобы вместо одного длинного, `needs` вместо жёстких стадий. Матрица только там, где нужна. Запуск джобов только по изменённым путям (`paths:`, `rules: changes:`). Отмена устаревших запусков (`concurrency`). Быстрые линтеры первыми. Свой раннер помощнее с тёплым кэшем. И измерение: сначала смотрим, какой шаг дольше всех.

??? question "Как ускорить пайплайн с 30 до 5 минут?"
    **Хороший ответ.** Сначала профилирую: время каждого джоба и шага. Затем: кэш зависимостей и слоёв образа, распараллеливание тестов (шардинг), перенос долгих проверок (e2e, полный скан) в ночной запуск или только в MR в `main`, `paths`-фильтры, чтобы правка README не запускала сборку образа, раннер с большим CPU и локальным кэшем. Отдельно — убрать `sleep` и ретраи-костыли. Результат проверяю на тех же метриках.

<div class="dp-done" data-id="m7-02"></div>

**Источники:** [Workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax), [Матрица](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations), [Кэширование зависимостей](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching), [Concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency), [actionlint](https://github.com/rhysd/actionlint).
