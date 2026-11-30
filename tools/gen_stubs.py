"""Генерирует заглушки модулей и docs/assets/data/modules.json из tools/modules.json."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
mods = json.loads((root / "tools/modules.json").read_text(encoding="utf-8"))
(root / "docs/assets/data/modules.json").write_text(json.dumps(mods, ensure_ascii=False, indent=1), encoding="utf-8")
trainers = json.loads((root / "tools/trainers.json").read_text(encoding="utf-8"))
(root / "docs/assets/data/trainers.json").write_text(json.dumps(trainers, ensure_ascii=False, indent=1), encoding="utf-8")
(root / "docs/assets/data/predict.json").write_text((root / "tools/predict.json").read_text(encoding="utf-8"), encoding="utf-8")
TRAIN = '\n## 🎮 Потренируйся\n\nВнешние тренажёры и игры по теме модуля. Отмечайте пройденные и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).\n\n<div class="dp-train" data-module="{mid}"></div>\n'
names = {m["id"]: f"{m['id'].upper()} · {m['title']}" for m in mods}
topics = {}
for t in trainers: topics.setdefault(t["topic"], []).append(t)
parts = []
for topic, items in topics.items():
    rows = "\n".join(f"| [{t['name']}]({t['url']}){{target=_blank}} | {t['what']} | {t['level']} | {', '.join(f'[{x.upper()}]({x}/index.md)' for x in t['modules'])} | {'🇷🇺' if t['lang']=='ru' else 'EN'} · {t['access']} |" for t in items)
    parts.append(f"## {topic}\n\n| Тренажёр | Что тренирует | Уровень | Модуль | Язык и доступ |\n|---|---|---|---|---|\n{rows}\n")
(root / "docs/trainers.md").write_text("""# 🎮 Тренажёры

Бесплатные интерактивные сервисы и игры для практики, сгруппированные по темам. В каждом модуле они же собраны в блоке «Потренируйся», где их можно отметить пройденными (+10 XP).

!!! info "Как выбирались"
    Все ссылки проверены 30.11.2026: страницы открываются. Приоритет — бесплатное и без регистрации. Доступность из России проверить напрямую не удалось. Где известны ограничения (HashiCorp, Docker ID), это указано в колонке «Доступ».

## Свои мини-игры курса

| Игра | Что тренирует | Где |
|---|---|---|
| ⌨️ Угадай команду | Команды Linux по описанию задачи | [M1 · урок 3](m1/03-teksty-i-potoki.md) |
| 🔐 Права chmod | Перевод прав rwx ↔ восьмеричные числа | [M1 · урок 4](m1/04-polzovateli-i-prava.md) |
| 💲 Что выведет Bash? | Кавычки, коды возврата, подстановки, pipefail | [M2 · урок 1](m2/01-pervyi-skript.md) |
| 🐍 Что выведет Python? | Типы, ссылки, срезы, JSON, исключения | [M2 · урок 4](m2/04-python-osnovy.md) |
| 🧮 Подсети | CIDR: размер сети, адрес сети, broadcast, «входит ли адрес» | [M3 · урок 2](m3/02-podseti-i-cidr.md) |
| 🌿 Угадай git-команду | Ветки, merge, rebase, revert, reflog, теги | [M4 · урок 2](m4/02-vetki-merge-rebase.md) |
| 🚦 Какой код ответа? | Коды HTTP по симптомам: 403, 502, 504, 413… | [M5 · урок 1](m5/01-nginx-osnovy.md) |
| 🐘 Угадай команду psql/SQL | Метакоманды psql, роли, GRANT, индексы, pg_dump | [M5 · урок 4](m5/04-postgresql-osnovy.md) |
| 🐳 Угадай docker-команду | run, logs, exec, build, тома, сети, compose, tag | [M6 · урок 1](m6/01-konteynery.md) |
| ⚙️ Угадай строку CI | GitHub Actions и GitLab CI: rules, when, extends, needs, permissions | [M7 · урок 5](m7/05-gitlab-ci.md) |
| 🏗 Угадай команду Terraform | init, plan, apply -replace, state, import, fmt, test, workspaces | [M8 · урок 5](m8/05-peremennye-i-cikly.md) |
| 🅰️ Угадай команду Ansible | ping, playbook --check --diff, --limit, теги, galaxy, vault, lint | [M9 · урок 4](m9/04-roli.md) |
| ☸️ Угадай команду kubectl и helm | get, describe, logs, rollout, port-forward, helm upgrade, rollback | [M10 · урок 2](m10/02-pody-i-deployment.md) |

""" + "\n".join(parts), encoding="utf-8")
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
{ms}{TRAIN.format(mid=m["id"])}""", encoding="utf-8")
rows = "\n".join(f"| {m['icon']} [{m['id'].upper()} · {m['title']}]({m['id']}/index.md) | {m['hours']} | {m['weeks']} | {m['milestone']} |" for m in mods)
(root / "docs/modules.md").write_text(f"""# Все модули

Всего {sum(m['hours'] for m in mods)} часов за 26 недель. Модуль открывается после квизов предыдущего (от 70 %).

| Модуль | Часы | Недели | Веха портфолио-проекта |
|---|---|---|---|
{rows}
""", encoding="utf-8")
print("ok", len(mods))
