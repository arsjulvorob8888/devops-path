# 6. Тесты pytest и веха проекта

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">🏁 веха · +100 XP</span> <span class="dp-chip">🎤 вопросы: зачем тесты, fixtures, mock, пирамида тестов</span>

## Термин

- **Автотест** — код, который запускает ваш код с известными входными данными и проверяет результат. Если тест красный, сборка в CI останавливается.
- **pytest** — самый популярный тестовый фреймворк Python. Он сам находит файлы `test_*.py` и функции `test_*`, а обычный `assert` показывает подробный разбор, если проверка не прошла.
- **Fixture** — подготовка окружения для теста. Встроенные фикстуры: `tmp_path` (временный каталог), `monkeypatch` (подменить переменную окружения или функцию), `capsys` (перехватить вывод).
- **`@pytest.mark.parametrize`** — один тест на много наборов данных.
- **`pytest.raises(ТипОшибки)`** — проверить, что код правильно падает.
- **Пирамида тестов**: много быстрых unit-тестов (функции), меньше интеграционных (вместе с файлами, БД, сетью), совсем мало end-to-end (весь сайт в браузере).

!!! example "Аналогия"
    Тесты — чек-лист пилота перед взлётом: короткий, одинаковый каждый раз и обязательный. Его не пропускают даже после тысячного полёта, потому что ошибку на земле исправить дёшево, а в воздухе — нет. CI — диспетчер, который не выпускает самолёт без заполненного чек-листа.

## Зачем

Сайт курса уже проверяет квизы скриптом `tools/check_content.py`. Но кто проверит сам проверяльщик? Тесты дают уверенность, что после правки скрипт ловит ошибки, а не молча пропускает их. На собеседовании фраза «мои скрипты покрыты тестами, и они бегут в CI» сильно выделяет кандидата на джуна.

## Схема

```mermaid
flowchart LR
  D["git push"] --> CI["GitHub Actions"]
  CI --> T["pytest -q"]
  T -- "красный" --> STOP["❌ сборка остановлена"]
  T -- "зелёный" --> C["check_content.py"] --> B["mkdocs build --strict"] --> R["Render деплой"]
```

## Практика (2 ч): тесты для функций

Вынесем проверку одного квиза в функцию, которую легко тестировать:

```python title="tools/quizlib.py"
"""Проверка структуры квиза. Возвращает список ошибок (пустой — всё хорошо)."""
REQUIRED = {"q", "options", "answer", "explain"}


def validate_quiz(quiz: dict, name: str) -> list[str]:
    errors = []
    if quiz.get("id") != name:
        errors.append(f"{name}: id != имя файла")
    questions = quiz.get("questions", [])
    if len(questions) < 3:
        errors.append(f"{name}: меньше 3 вопросов")
    for i, item in enumerate(questions, 1):
        if not REQUIRED <= item.keys():
            errors.append(f"{name} #{i}: нет обязательных полей")
        elif not 0 <= item["answer"] < len(item["options"]):
            errors.append(f"{name} #{i}: answer вне диапазона")
    return errors
```

```python title="tests/test_quizlib.py"
import json

import pytest

from tools.quizlib import validate_quiz


def make(n=3, answer=0):
    q = {"q": "?", "options": ["a", "b"], "answer": answer, "explain": "…"}
    return {"id": "m2-01", "questions": [dict(q) for _ in range(n)]}


def test_valid_quiz_has_no_errors():
    assert validate_quiz(make(), "m2-01") == []


@pytest.mark.parametrize("answer", [-1, 2, 10])
def test_answer_out_of_range(answer):
    errors = validate_quiz(make(answer=answer), "m2-01")
    assert any("answer вне диапазона" in e for e in errors)


def test_too_few_questions():
    assert "m2-01: меньше 3 вопросов" in validate_quiz(make(n=2), "m2-01")


def test_wrong_id():
    assert validate_quiz(make(), "m2-02")[0].startswith("m2-02: id")


def test_real_quizzes_are_valid():
    """Интеграционный тест: все квизы сайта проходят проверку."""
    from pathlib import Path
    for f in Path("docs/assets/data/quizzes").glob("*.json"):
        assert validate_quiz(json.loads(f.read_text(encoding="utf-8")), f.stem) == [], f.name
```

```bash
cd ~/projects/DevOps-MyPath            # ваш репозиторий практики
source .venv/bin/activate
pip install pytest && echo "pytest" >> requirements-dev.txt
touch tools/__init__.py tests/__init__.py
pytest -q                             # ожидаем: 7 passed (5 тестов, один из них — на 3 набора данных)
```

Сломайте специально: поменяйте `<` на `<=` в `validate_quiz` и снова запустите `pytest -q`. Тест `test_answer_out_of_range[2]` покраснеет. Это и есть смысл тестов: они ловят тихие ошибки.

Ещё три приёма, которые пригодятся:

```python
def test_healthcheck_env(monkeypatch):
    monkeypatch.setenv("TIMEOUT", "1")           # подмена переменной окружения
    import os
    assert os.environ["TIMEOUT"] == "1"


def test_writes_file(tmp_path):
    p = tmp_path / "report.json"                 # временный каталог, удалится сам
    p.write_text("[]", encoding="utf-8")
    assert p.read_text(encoding="utf-8") == "[]"


def test_bad_int():
    with pytest.raises(ValueError):
        int("сорок два")
```

## 🏁 Веха проекта M2

!!! success "Что сделать в своём репозитории `DevOps-MyPath`"
    1. Перенести проверку квизов из `tools/check_content.py` в функции (`tools/quizlib.py`), а `check_content.py` сделать тонкой обёрткой над ними.
    2. Добавить `tests/` минимум с 5 тестами (валидный квиз, неверный `answer`, мало вопросов, неверный `id`, все реальные квизы валидны).
    3. В `Makefile` добавить цель: `test: ; python3 -m pytest -q`, а в `build` — зависимость от `test`.
    4. Добавить `scripts/backup.sh` или `scripts/healthcheck.py` из уроков 3 и 5, прошедший `shellcheck` и тесты.
    5. Шаг `pytest -q` в `.github/workflows/ci.yml` перед сборкой. Проверка: `make test` зелёный, в Actions зелёная галочка.
    6. Коммиты: `test: unit-тесты проверки квизов`, `ci: pytest в пайплайне`.

<div class="dp-done" data-id="m2-milestone" data-xp="100" data-label="Веха M2: скрипты и тесты в проекте"></div>

!!! warning "Частые ошибки"
    - **Тест зависит от сети или времени.** Сегодня он зелёный, а завтра красный («flaky»). Внешние вызовы подменяют через `monkeypatch` или моки.
    - **Тесты зависят от порядка.** Каждый тест должен сам готовить данные (fixtures), а не рассчитывать на предыдущий.
    - **Проверка «ничего не упало».** Тест без `assert` ничего не проверяет.
    - **`ModuleNotFoundError: tools`.** Запускайте `pytest` из корня репозитория и добавьте `__init__.py` или `pythonpath = .` в `pytest.ini`.

## Квиз

<div class="dp-quiz" data-quiz="m2-06"></div>

## На собеседовании

??? question "Зачем DevOps-инженеру писать тесты?"
    **Хороший ответ.** Скрипты и инфраструктурный код ломают прод так же, как код приложения. Тесты ловят регрессии до мержа, служат документацией к поведению и позволяют смело рефакторить. В CI тесты — это гейт: без зелёных тестов нет деплоя. Для инфраструктуры есть свои инструменты: `shellcheck`, `terraform validate`/`tflint`, Molecule для Ansible, `helm lint`.

??? question "Что такое пирамида тестирования?"
    **Хороший ответ.** В основании много быстрых и дешёвых unit-тестов, выше — меньше интеграционных, на вершине — немного медленных и хрупких end-to-end тестов. Если сделать наоборот («рожок мороженого»), CI будет медленным и нестабильным.

??? question "Что такое fixture и mock в pytest?"
    **Хороший ответ.** Fixture — функция, которая готовит и убирает окружение теста: временные файлы, подключение, тестовые данные. Подключается через аргумент теста. Mock — подмена реальной зависимости, например HTTP-вызова, на управляемую заглушку (`monkeypatch`, `unittest.mock`), чтобы тест был быстрым и не зависел от сети.

??? question "Тест иногда падает, иногда проходит. Что делать?"
    **Хороший ответ.** Это flaky-тест. Найти источник недетерминизма: сеть, время, порядок тестов, общие данные, гонки. Сделать тест детерминированным (моки, свои фикстуры, фиксированное время), а не просто добавлять ретраи. Пока не исправлен, пометить его и завести задачу, но не игнорировать молча.

<div class="dp-done" data-id="m2-06"></div>

**Источники:** [документация pytest](https://docs.pytest.org/en/stable/): Get Started, How to use fixtures, How to parametrize, How to monkeypatch, `tmp_path`.
