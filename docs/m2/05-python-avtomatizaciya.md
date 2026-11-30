# 5. Python-автоматизация: файлы, JSON, HTTP, subprocess

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎤 вопросы: исключения, subprocess, JSON/YAML, переменные окружения</span>

## Термин

- **JSON** — текстовый формат данных API и конфигов. `json.load(f)` превращает файл в словари и списки, `json.dumps(obj, ensure_ascii=False, indent=2)` делает обратное.
- **YAML** — формат конфигов Kubernetes, Ansible, CI. Его читают через `yaml.safe_load` из пакета PyYAML (не из стандартной библиотеки). Обычный `yaml.load` без безопасного загрузчика может создавать произвольные объекты Python.
- **HTTP-запрос**: в стандартной библиотеке есть `urllib.request`, популярная внешняя библиотека — `requests`. **Всегда** указывайте `timeout`.
- **`subprocess.run([...], check=True, capture_output=True, text=True)`** запускает внешнюю команду. Аргументы передаются списком, без shell. При ненулевом коде выбрасывается `CalledProcessError`.
- **Исключения**: `try / except Тип as e / else / finally`. Ловите конкретные типы, а не голый `except:`.
- **`logging`** — журнал с уровнями DEBUG < INFO < WARNING < ERROR < CRITICAL. Это лучше, чем `print`: есть время, уровень и вывод в stderr.
- **Переменные окружения**: `os.environ["TOKEN"]` (`KeyError`, если нет) или `os.environ.get("TOKEN")`. Секреты передают так, а не пишут в коде.

!!! example "Аналогия"
    Скрипт — диспетчер службы доставки. JSON — накладная, которую понимает любой склад. `subprocess` — звонок водителю с готовым списком адресов: без пересказа через секретаря-shell, который может переврать. `timeout` — правило «если клиент не открыл за 5 минут, едем дальше», иначе машина простоит весь день.

## Зачем

Проверить, что сайт отвечает, собрать отчёт из API облака, сверить конфиги, запустить `git` или `terraform` и разобрать их JSON-вывод — это ежедневные задачи DevOps. В проекте из таких скриптов вырастут проверки в CI (M7) и мониторинг (M11).

## Схема: health-check сайта

```mermaid
flowchart LR
  C[(urls.json)] --> P[healthcheck.py]
  E["ENV: TIMEOUT"] --> P
  P -->|"GET, timeout"| W1["devops-path.onrender.com"]
  P -->|"GET"| W2["…"]
  P --> R[(report.json)]
  P --> X{"все 200?"}
  X -- да --> Z0["exit 0"]
  X -- нет --> Z1["exit 1 → алерт в CI"]
```

## Практика (3 ч)

```json title="~/m2/py/urls.json"
{"urls": ["https://devops-path-f3e3.onrender.com/", "https://devops-path-f3e3.onrender.com/m2/", "https://example.invalid/"]}
```

```python title="~/m2/py/healthcheck.py"
#!/usr/bin/env python3
"""Проверяет список URL и пишет отчёт в JSON. Код выхода 1, если что-то не работает."""
import json
import logging
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

log = logging.getLogger("healthcheck")


def check(url: str, timeout: float) -> dict:
    start = time.monotonic()
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            status = resp.status
    except urllib.error.HTTPError as e:      # сервер ответил, но 4xx/5xx
        status = e.code
    except (urllib.error.URLError, TimeoutError) as e:  # DNS, отказ, таймаут
        log.warning("%s: %s", url, e)
        status = None
    return {"url": url, "status": status, "ms": round((time.monotonic() - start) * 1000)}


def main(config: str = "urls.json") -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    timeout = float(os.environ.get("TIMEOUT", "10"))
    urls = json.loads(Path(config).read_text(encoding="utf-8"))["urls"]
    results = [check(u, timeout) for u in urls]
    Path("report.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    bad = [r for r in results if r["status"] != 200]
    for r in results:
        log.info("%-45s %s %s мс", r["url"], r["status"], r["ms"])
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
```

```bash
cd ~/m2/py
TIMEOUT=60 python3 healthcheck.py; echo "код: $?"   # 1 — example.invalid не существует
cat report.json
```

Free-план Render усыпляет сайт после простоя, поэтому первый запрос может идти до минуты. Отсюда `TIMEOUT=60`.

`subprocess` и разбор вывода команды:

```python
import json, subprocess

r = subprocess.run(["git", "log", "-3", "--pretty=%h %s"], capture_output=True, text=True, check=True)
print(r.stdout)

try:
    subprocess.run(["ls", "/нет"], capture_output=True, text=True, check=True)
except subprocess.CalledProcessError as e:
    print("код", e.returncode, "stderr:", e.stderr.strip())

# многие утилиты умеют JSON — разбирайте его, а не текст
out = subprocess.run(["ip", "-j", "addr"], capture_output=True, text=True, check=True).stdout
print([i["ifname"] for i in json.loads(out)])
```

!!! warning "Частые ошибки"
    - **`shell=True` со строкой от пользователя.** Это shell-инъекция: `name="x; rm -rf ~"`. Передавайте список аргументов.
    - **Запрос без `timeout`.** Скрипт в CI зависает на часы.
    - **Голый `except:`.** Глотает `KeyboardInterrupt` и опечатки в коде. Ловите конкретные типы и логируйте.
    - **Токен в коде.** Он попадёт в Git навсегда. Используйте переменные окружения и секреты CI (M7, M12).
    - **Кодировка.** На Windows `open()` по умолчанию может открыть файл не в UTF-8. Указывайте `encoding="utf-8"`.

## Квиз

<div class="dp-quiz" data-quiz="m2-05"></div>

## На собеседовании

??? question "Как запустить внешнюю команду из Python и проверить, что она успешна?"
    **Хороший ответ.** `subprocess.run(["cmd", "arg"], check=True, capture_output=True, text=True, timeout=…)`. `check=True` выбрасывает `CalledProcessError` с `returncode`, `stdout` и `stderr`. Без `shell=True`, аргументы списком, чтобы не было инъекций. `os.system` устарел: он не даёт вывод и плохо обрабатывает ошибки.

??? question "Как обрабатывать ошибки в Python? Что делают `else` и `finally`?"
    **Хороший ответ.** `try` — опасный код, `except КонкретныйТип` — обработка, `else` — выполняется, если исключения не было, `finally` — выполняется всегда (закрыть файл, снять блокировку). Ресурсы удобнее закрывать через `with`. Свои ошибки поднимают через `raise ValueError("…")`.

??? question "Как безопасно читать YAML в Python?"
    **Хороший ответ.** `yaml.safe_load` из PyYAML. Он создаёт только базовые типы: словари, списки, строки, числа. Небезопасный загрузчик может по тегам создать произвольный объект Python, это уязвимость при недоверенных данных.

??? question "Как передать секрет скрипту?"
    **Хороший ответ.** Через переменную окружения (`os.environ`), секреты CI/CD, файл с ограниченными правами (`600`) или менеджер секретов (Vault, Lockbox). Не через аргументы командной строки: их видно в `ps` и в `/proc/PID/cmdline`. И никогда не хранить секрет в коде.

??? question "Как получить все переменные окружения? Чем `export VAR` отличается от просто `VAR`?"
    **Хороший ответ.** В shell — `env` или `printenv`, в Python — `os.environ`. Переменная без `export` живёт только в текущем shell, с `export` её наследуют дочерние процессы, в том числе ваш Python-скрипт.

<div class="dp-done" data-id="m2-05"></div>

**Источники:** [json](https://docs.python.org/3/library/json.html), [subprocess](https://docs.python.org/3/library/subprocess.html), [urllib.request](https://docs.python.org/3/library/urllib.request.html), [logging HOWTO](https://docs.python.org/3/howto/logging.html), [PyYAML](https://pyyaml.org/wiki/PyYAMLDocumentation), [Requests: timeouts](https://requests.readthedocs.io/en/latest/user/advanced/#timeouts).
