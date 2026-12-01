"""Пишет site/assets/js/sync-config.js после mkdocs build.

Если задана PROGRESS_WRITER_URI (postgresql://progress_writer:...@<host>/progress), включает отправку
копии прогресса в Neon по HTTP. Строку подключения не печатает. Без переменной оставляет заглушку
(DP_SYNC = null) — сайт работает как раньше, только с localStorage.
"""
import json
import os
import pathlib
import sys
import urllib.parse

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "site/assets/js/sync-config.js"
if not out.parent.is_dir():
    sys.exit("нет site/assets/js — сначала mkdocs build")

uri = os.environ.get("PROGRESS_WRITER_URI", "").strip()
cfg = None
if uri:
    u = urllib.parse.urlsplit(uri)
    host = u.hostname or ""
    csp = (root / "render.yaml").read_text(encoding="utf-8")
    if u.scheme not in ("postgres", "postgresql") or not u.password:
        print("PROGRESS_WRITER_URI: неверный формат — синхронизация выключена")
    elif u.username != "progress_writer":
        print("PROGRESS_WRITER_URI: разрешена только роль progress_writer — синхронизация выключена")
    elif not host.endswith(".neon.tech") or f"https://{host}" not in csp:
        print("PROGRESS_WRITER_URI: хост не из Neon или не разрешён в CSP connect-src — синхронизация выключена")
    else:
        cfg = {"url": f"https://{host}/sql", "conn": uri}
        print(f"синхронизация включена: https://{host}/sql (роль progress_writer)")
else:
    print("PROGRESS_WRITER_URI не задана — синхронизация выключена, работает только localStorage")

body = "window.DP_SYNC = " + (json.dumps(cfg, ensure_ascii=False) if cfg else "null") + ";\n"
out.write_text("/* создано tools/write_sync_config.py при сборке */\n" + body, encoding="utf-8")
