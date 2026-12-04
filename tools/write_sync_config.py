"""Пишет site/assets/js/sync-config.js после mkdocs build.

Если задана PROGRESS_WRITER_URI (postgresql://progress_writer:...@<host>/progress), включает отправку
копии прогресса в Neon по HTTP. Если задан PROGRESS_PING_URL, после успешной копии браузер шлёт
короткий сигнал. Адрес — только реле курса (https://devops-path-relay*.onrender.com/signal, см. relay/)
или https://api2.cursor.sh. Bearer в браузер не попадает: его знает только реле.

Строку подключения, URL с query и токен скрипт не печатает. Без переменных оставляет заглушки
(DP_SYNC = null, DP_PING = null) — сайт работает как раньше, только с localStorage.
"""
import json
import os
import pathlib
import re
import sys
import urllib.parse

PING_HOSTS = ("api2.cursor.sh",)
RELAY_RE = re.compile(r"^devops-path-relay[a-z0-9-]*\.onrender\.com$")


def ping_cfg(url, bearer, csp):
    """Конфиг сигнала или None. Хост — реле курса или api2.cursor.sh, и только если он есть в CSP.
    bearer оставлен для совместимости вызова и игнорируется: секрет в публичный JS не кладём."""
    url = (url or "").strip()
    if not url:
        return None
    try:
        u = urllib.parse.urlsplit(url)
        host = (u.hostname or "").rstrip(".").lower()
        port, username, password, scheme = u.port, u.username, u.password, u.scheme
    except ValueError:
        return None
    if scheme != "https" or username or password or (port and port != 443):
        return None
    if not (host in PING_HOSTS or RELAY_RE.match(host)):
        return None
    if f"https://{host}" not in (csp or ""):
        return None
    if any(c in url for c in "\r\n\x00 "):
        return None
    return {"url": url}


def main():
    root = pathlib.Path(__file__).resolve().parent.parent
    out = root / "site/assets/js/sync-config.js"
    if not out.parent.is_dir():
        sys.exit("нет site/assets/js — сначала mkdocs build")

    uri = os.environ.get("PROGRESS_WRITER_URI", "").strip()
    csp = (root / "render.yaml").read_text(encoding="utf-8")
    cfg = None
    if uri:
        u = urllib.parse.urlsplit(uri)
        host = u.hostname or ""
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

    ping_url = os.environ.get("PROGRESS_PING_URL", "")
    ping = ping_cfg(ping_url, os.environ.get("PROGRESS_PING_BEARER", ""), csp)
    if (ping_url or "").strip() and ping is None:
        print("PROGRESS_PING_URL: нужен https://devops-path-relay*.onrender.com/signal (или api2.cursor.sh) без логина в URL, хост должен быть в CSP connect-src — сигнал выключен")
    elif ping:
        print("сигнал наставнику включён: " + urllib.parse.urlsplit(ping["url"]).hostname)
        if os.environ.get("PROGRESS_PING_BEARER", "").strip():
            print("PROGRESS_PING_BEARER на сайте не нужен и игнорируется: Bearer хранит только реле")
    else:
        print("PROGRESS_PING_URL не задан — сигнал наставнику выключен")

    def js(value):
        return json.dumps(value, ensure_ascii=False) if value else "null"

    out.write_text(
        "/* создано tools/write_sync_config.py при сборке */\n"
        "window.DP_SYNC = " + js(cfg) + ";\n"
        "window.DP_PING = " + js(ping) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
