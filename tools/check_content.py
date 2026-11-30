"""Проверка контента перед сборкой: квизы валидны, каждый квиз на странице существует."""
import json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
docs, errors = root / "docs", []
quizzes = {}
for f in sorted((docs / "assets/data/quizzes").glob("*.json")):
    q = json.loads(f.read_text(encoding="utf-8"))
    if q.get("id") != f.stem: errors.append(f"{f.name}: id != имя файла")
    for i, item in enumerate(q.get("questions", []), 1):
        if not {"q", "options", "answer", "explain"} <= item.keys(): errors.append(f"{f.name} #{i}: нет обязательных полей")
        elif not 0 <= item["answer"] < len(item["options"]): errors.append(f"{f.name} #{i}: answer вне диапазона")
    if len(q.get("questions", [])) < 3: errors.append(f"{f.name}: меньше 3 вопросов")
    quizzes[f.stem] = q
for md in docs.rglob("*.md"):
    for qid in re.findall(r'data-quiz="([^"]+)"', md.read_text(encoding="utf-8")):
        if qid not in quizzes: errors.append(f"{md.relative_to(root)}: нет квиза {qid}")
mods = json.loads((root / "tools/modules.json").read_text(encoding="utf-8"))
if sum(m["hours"] for m in mods) != 500: errors.append("сумма часов модулей != 500")
tr = json.loads((root / "tools/trainers.json").read_text(encoding="utf-8"))
ids = [t["id"] for t in tr]
if len(ids) != len(set(ids)): errors.append("trainers.json: повторяющиеся id")
for t in tr:
    if not t["url"].startswith("https://"): errors.append(f"тренажёр {t['id']}: ссылка не https")
    for x in t["modules"]:
        if x not in {m["id"] for m in mods}: errors.append(f"тренажёр {t['id']}: нет модуля {x}")
for m in mods:
    if not any(m["id"] in t["modules"] for t in tr) and m["id"] not in ("m13",): errors.append(f"{m['id']}: нет ни одного тренажёра")
# Шрифты: каждый url(...) в CSS (не data:/http:) должен существовать в репозитории
for css in sorted(docs.rglob("*.css")):
    text = css.read_text(encoding="utf-8")
    for quote, raw in re.findall(r"url\((['\"]?)([^)'\"]+)\1\)", text):
        url = raw.strip()
        if url.startswith(("data:", "http://", "https://", "//", "#")):
            continue
        rel = url.split("?", 1)[0].split("#", 1)[0]
        dest = (css.parent / rel).resolve()
        try:
            dest.relative_to(root.resolve())
        except ValueError:
            errors.append(f"{css.relative_to(root)}: url вне репозитория: {url}")
            continue
        if not dest.is_file():
            errors.append(f"{css.relative_to(root)}: нет файла для url({url})")

# Иконки сайта: файл на месте или sidecar .b64 (его материализует workflow)
for rel in (
    "docs/assets/icons/favicon.svg",
    "docs/assets/icons/favicon.ico",
    "docs/assets/icons/apple-touch-icon.png",
    "docs/assets/icons/icon-192.png",
    "docs/assets/icons/icon-512.png",
    "docs/assets/icons/og-image.png",
    "docs/assets/icons/site.webmanifest",
):
    path = root / rel
    sidecar = pathlib.Path(str(path) + ".b64")
    if path.is_file() and path.stat().st_size > 0:
        continue
    if sidecar.is_file() and sidecar.stat().st_size > 0:
        continue
    errors.append(f"нет иконки {rel}")

print(f"тренажёров: {len(tr)}")
print(f"квизов: {len(quizzes)}, вопросов: {sum(len(q['questions']) for q in quizzes.values())}, модулей: {len(mods)}")
if errors:
    print("\n".join("ОШИБКА: " + e for e in errors)); sys.exit(1)
print("OK")
