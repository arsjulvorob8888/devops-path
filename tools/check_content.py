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
print(f"квизов: {len(quizzes)}, вопросов: {sum(len(q['questions']) for q in quizzes.values())}, модулей: {len(mods)}")
if errors:
    print("\n".join("ОШИБКА: " + e for e in errors)); sys.exit(1)
print("OK")
