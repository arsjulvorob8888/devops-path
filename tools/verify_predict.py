"""Проверяет, что ответы мини-игры «Что выведет?» совпадают с реальным выводом bash и python."""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "tools" / "predict.json").read_text(encoding="utf-8"))
RUN = {"bash": ["bash", "-c"], "python": [sys.executable, "-c"]}
bad = 0
for lang, tasks in data.items():
    for code, answer, _ in tasks:
        out = subprocess.run(RUN[lang] + [code], capture_output=True, text=True, env={"PATH": "/usr/bin:/bin", "LC_ALL": "C.UTF-8"}).stdout.strip()
        if out != answer:
            bad += 1
            print(f"FAIL [{lang}] {code!r}: ожидали {answer!r}, получили {out!r}")
print(f"predict: {sum(len(t) for t in data.values())} задач, ошибок {bad}")
sys.exit(1 if bad else 0)
