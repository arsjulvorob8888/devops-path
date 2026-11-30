# 4. Python для DevOps: основы и окружение

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎮 игра «Что выведет Python?» · +30 XP</span> <span class="dp-chip">🎤 вопросы: venv, pip, изменяемые типы, Bash vs Python</span>

## Термин

- **Python** — интерпретируемый язык с динамической типизацией. Отступы — часть синтаксиса: блок задаётся отступом в 4 пробела, а не скобками.
- **Типы**: `int`, `float`, `str`, `bool`, `None` и коллекции: `list` (список, изменяемый), `tuple` (кортеж, неизменяемый), `dict` (словарь «ключ → значение»), `set` (множество).
- **Изменяемость**: `list`, `dict` и `set` можно менять на месте. Присваивание `b = a` не копирует объект, а создаёт вторую ссылку на тот же.
- **Виртуальное окружение (venv)** — отдельная папка со своим интерпретатором и пакетами для проекта: `python3 -m venv .venv`. Зависимости фиксируют в `requirements.txt`.
- **pip** — установщик пакетов из PyPI. В Ubuntu 23.04+ и Debian 12 системный `pip install` запрещён (PEP 668, ошибка `externally-managed-environment`). Пакеты ставят в venv, а утилиты — через `pipx`.
- **Модуль** — файл `.py`, **пакет** — папка модулей. Стандартная библиотека даёт `pathlib`, `json`, `argparse`, `subprocess`, `logging`, `urllib` без установки.

!!! example "Аналогия"
    venv — отдельный ящик с инструментами для каждого проекта. В одном проекте лежит молоток версии 2, в другом — версии 3, и они не мешают друг другу. Системный Python — общий ящик в подсобке: если складывать туда всё подряд, сломаются утилиты самой ОС.

## Зачем

Python — второй язык DevOps после Bash: на нём пишут утилиты, работу с API облаков, модули Ansible, сложные проверки в CI. Python упоминается в описании многих вакансий из нашей выборки hh.ru. В этом проекте он уже работает: `tools/check_content.py` проверяет квизы при каждой сборке.

## Схема: проект на Python

```mermaid
flowchart LR
  R[requirements.txt] -->|pip install -r| V[(.venv)]
  S[script.py] -->|import| L["стандартная библиотека"]
  S -->|import| V
  S --> O["exit code 0/1 → CI"]
  G[.gitignore] -.->|.venv не коммитим| V
```

## Практика (3 ч, WSL2)

```bash
sudo apt install -y python3 python3-venv python3-pip
python3 --version                    # Ubuntu 24.04 — Python 3.12
mkdir -p ~/m2/py && cd ~/m2/py
python3 -m venv .venv && source .venv/bin/activate   # приглашение начнётся с (.venv)
pip install requests && pip freeze > requirements.txt
echo ".venv/" >> .gitignore
deactivate                           # выйти из окружения
```

В VS Code установите расширение Python (Microsoft) и выберите интерпретатор `.venv` через `Ctrl+Shift+P` → «Python: Select Interpreter».

Первый инструмент — отчёт о размере каталогов:

```python title="~/m2/py/du.py"
#!/usr/bin/env python3
"""Показывает N самых больших файлов в каталоге."""
import argparse
from pathlib import Path


def biggest(root: Path, n: int) -> list[tuple[int, Path]]:
    files = [(p.stat().st_size, p) for p in root.rglob("*") if p.is_file()]
    return sorted(files, reverse=True)[:n]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("path", type=Path)
    ap.add_argument("-n", type=int, default=5, help="сколько файлов показать")
    args = ap.parse_args()
    if not args.path.is_dir():
        print(f"Нет каталога: {args.path}")
        return 1
    for size, path in biggest(args.path, args.n):
        print(f"{size / 1024:10.1f} КБ  {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

```bash
python3 du.py /var/log -n 3
python3 du.py --help        # argparse сам сделал справку
python3 du.py /нет; echo $? # 1
```

Разберите, что делает каждая строка: аннотации типов `-> int` подсказывают редактору и линтерам, `if __name__ == "__main__"` позволяет импортировать функцию в тестах (урок 6), а `raise SystemExit(main())` превращает возвращённое число в код выхода для CI.

## Мини-игра

<div class="dp-game" data-game="predict" data-set="python"></div>

!!! warning "Частые ошибки"
    - **`sudo pip install`.** Ломает системные пакеты. Используйте venv или `pipx`.
    - **Изменяемое значение по умолчанию.** В `def f(items=[])` список создаётся один раз и копит данные между вызовами. Правильно: `items=None`, а внутри `items = items or []`.
    - **Смешение табов и пробелов.** Получите `IndentationError`. Настройте редактор на 4 пробела.
    - **Сравнение дробных через `==`.** `0.1 + 0.2 == 0.3` — `False`. Используйте `math.isclose`.

## Квиз

<div class="dp-quiz" data-quiz="m2-04"></div>

## На собеседовании

??? question "Когда писать на Bash, а когда на Python?"
    **Хороший ответ.** Bash — склеить готовые утилиты и поработать с файлами, если скрипт до 50–100 строк. Python — когда нужны структуры данных, JSON или YAML, HTTP и API, обработка ошибок, тесты и переносимость (Windows). Признаки, что пора переходить: появились массивы словарей, много `sed`/`awk`, сложно тестировать.

??? question "Что такое виртуальное окружение и зачем оно?"
    **Хороший ответ.** Изолированный набор пакетов для проекта: свой `site-packages` и ссылка на интерпретатор. Решает конфликты версий между проектами и не трогает системный Python. Создаётся через `python3 -m venv .venv`, зависимости фиксируются в `requirements.txt` (или `pyproject.toml` + lock-файл), папку `.venv` в Git не коммитят.

??? question "Чем list отличается от tuple, а dict от set?"
    **Хороший ответ.** `list` изменяемый, `tuple` нет. Кортеж можно использовать как ключ словаря, и он чуть легче. `dict` хранит пары «ключ → значение», `set` — только уникальные ключи. Поиск в обоих в среднем O(1), потому что они построены на хеш-таблицах.

??? question "Что такое изменяемые и неизменяемые объекты? Что выведет `a=[1]; b=a; b.append(2); print(a)`?"
    **Хороший ответ.** Выведет `[1, 2]`: `b` — вторая ссылка на тот же список. Неизменяемые: `int`, `str`, `tuple`, `frozenset`, их «изменение» создаёт новый объект. Копию списка делают через `a.copy()` или `list(a)`, глубокую копию — через `copy.deepcopy`.

??? question "Почему образ с Python весит сотни мегабайт, а с Go — 10 МБ?"
    **Хороший ответ.** Go компилируется в статический бинарник, которому почти ничего не нужно, поэтому образ может быть `scratch` или `distroless`. Python-приложению нужен интерпретатор, стандартная библиотека и зависимости, часто ещё системные библиотеки. Уменьшают образ через `python:3.12-slim`, multi-stage сборку и `pip install --no-cache-dir` (подробно в M6).

<div class="dp-done" data-id="m2-04"></div>

**Источники:** [Учебник Python](https://docs.python.org/3/tutorial/), [venv](https://docs.python.org/3/library/venv.html), [argparse](https://docs.python.org/3/library/argparse.html), [pathlib](https://docs.python.org/3/library/pathlib.html), [PEP 668](https://peps.python.org/pep-0668/).
