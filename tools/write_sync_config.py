"""Пишет site/assets/js/sync-config.js после mkdocs build.

Если задана PROGRESS_WRITER_URI (postgresql://progress_writer:...@<host>/progress), включает отправку
копии прогресса в Neon по HTTP. Если задан PROGRESS_PING_URL (только https://api2.cursor.sh/…),
после успешной копии браузер шлёт короткий сигнал наставнику. Необязательный
PROGRESS_PING_BEARER уходит заголовком Authorization.

Строку подключения, URL с query и токен скрипт не печатает. Без переменных оставляет заглушки
(DP_SYNC = null, DP_PING = null) — сайт работает как раньше, только с localStorage.
"""
import json
import os
import pathlib
import sys
import urllib.parse

PING_ORIGIN = "https://api2.cursor.sh"


def ping_cfg(url, bearer, csp):
    """Конфиг сигнала или None. Хост только api2.cursor.sh и только если он есть в CSP."""
    url = (url or "").strip()
    bearer = (bearer or "").strip()
    if not url:
        return None
    try:
        u = urllib.parse.urlsplit(url)
        host = (u.hostname or "").rstrip(".").lower()
        port, username, password, scheme = u.port, u.username, u.password, u.scheme
    except ValueError:
        return None
    if scheme != "https" or host != "api2.cursor.sh" or username or password or (port and port != 443):
        return None
    if PING_ORIGIN not in (csp or ""):
        return None
    if any(c in bearer for c in "\r\n\x00"):
        return None
    cfg = {"url": url}
    if bearer:
        cfg["bearer"] = bearer
    return cfg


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
        print("PROGRESS_PING_URL: нужен https://api2.cursor.sh/… без логина в URL, хост должен быть в CSP connect-src — сигнал выключен")
    elif ping:
        print(f"сигнал наставнику включён: {PING_ORIGIN}")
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
