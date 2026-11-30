"""Генерирует заглушки модулей и docs/assets/data/modules.json из tools/modules.json."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
mods = json.loads((root / "tools/modules.json").read_text(encoding="utf-8"))
(root / "docs/assets/data/modules.json").write_text(json.dumps(mods, ensure_ascii=False, indent=1), encoding="utf-8")
for m in mods:
    if m.get("status") == "open":
        continue
    d = root / "docs" / m["id"]; d.mkdir(parents=True, exist_ok=True)
    goals = "\n".join(f"- [ ] {g}" for g in m["goals"])
    ms = "" if m["milestone"] == "—" else f'\n!!! success "Веха портфолио-проекта"\n    {m["milestone"]}\n'
    (d / "index.md").write_text(f"""# {m['icon']} {m['id'].upper()} · {m['title']}

<span class="dp-chip">⏱ {m['hours']} ч</span> <span class="dp-chip">📅 недели {m['weeks']}</span> <span class="dp-chip dp-chip--soon">скоро</span>

!!! info "Модуль в разработке"
    Уроки появятся после одобрения структуры модуля. Модуль откроется на карте навыков, когда квизы предыдущего модуля будут сданы на 70 % и выше.

## Цели модуля

{goals}
{ms}""", encoding="utf-8")
rows = "\n".join(f"| {m['icon']} [{m['id'].upper()} · {m['title']}]({m['id']}/index.md) | {m['hours']} | {m['weeks']} | {m['milestone']} |" for m in mods)
(root / "docs/modules.md").write_text(f"""# Все модули

Всего {sum(m['hours'] for m in mods)} часов за 26 недель. Модуль открывается после квизов предыдущего (от 70 %).

| Модуль | Часы | Недели | Веха портфолио-проекта |
|---|---|---|---|
{rows}
""", encoding="utf-8")
print("ok", len(mods))
