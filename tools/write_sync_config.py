"""Пишет site/assets/js/sync-config.js после mkdocs build.

Если задана PROGRESS_WRITER_URI (postgresql://progress_writer:...@<host>/progress), включает отправку
копии прогресса в Neon по HTTP. Копия необязательна: сигнал наставнику от неё не зависит.

Адрес сигнала: PROGRESS_PING_URL, а если его нет — https://<RELAY_HOSTNAME>/signal.
Хост по умолчанию — реле курса (devops-path-relay*.onrender.com) или api2.cursor.sh.
Чужой хост (Fly, Railway, Timeweb) включается только переменной PROGRESS_PING_ALLOW_HOST.
Хост должен быть в CSP: точный https://<хост> или wildcard вроде https://*.onrender.com.
Bearer в браузер не попадает: его знает только реле.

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
HOST_RE = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+")


def csp_allows(host, csp):
    """Точный https://хост в тексте CSP или wildcard https://*.родитель для поддомена."""
    text = csp or ""
    if f"https://{host}" in text:
        return True
    for raw in text.split():
        token = raw.strip(";,'\"")
        if not token.startswith("https://*."):
            continue
        suffix = token[len("https://*"):]
        if suffix.startswith(".") and host.endswith(suffix) and len(host) > len(suffix):
            return True
    return False


def host_permitted(host, allow_host):
    """Реле курса и api2.cursor.sh — всегда. Остальные хосты — только один явный hostname."""
    if host in PING_HOSTS or RELAY_RE.match(host):
        return True
    allow = (allow_host or "").strip().rstrip(".").lower()
    if not allow or not HOST_RE.fullmatch(allow):
        return False
    return host == allow


def ping_cfg(url, bearer, csp, allow_host=""):
    """Конфиг сигнала или None. bearer оставлен для совместимости вызова и игнорируется."""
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
    if not host_permitted(host, allow_host):
        return None
    if not csp_allows(host, csp):
        return None
    if any(c in url for c in "\r\n\x00 "):
        return None
    return {"url": url}


def url_from_relay_host(raw):
    """https://<hostname>/signal или пустая строка. Значение в ответ не копируется."""
    host = (raw or "").strip().rstrip(".").lower()
    if not HOST_RE.fullmatch(host):
        return ""
    return f"https://{host}/signal"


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

    explicit = os.environ.get("PROGRESS_PING_URL", "").strip()
    relay_raw = os.environ.get("RELAY_HOSTNAME", "")
    built = "" if explicit else url_from_relay_host(relay_raw)
    ping_url = explicit or built
    ping = ping_cfg(ping_url, os.environ.get("PROGRESS_PING_BEARER", ""), csp, os.environ.get("PROGRESS_PING_ALLOW_HOST", ""))
    if ping_url and ping is None:
        print("PROGRESS_PING_URL: нужен https без логина в URL; хост — реле devops-path-relay*.onrender.com, api2.cursor.sh или PROGRESS_PING_ALLOW_HOST, и он должен быть в CSP — сигнал выключен")
    elif not ping_url and relay_raw.strip():
        print("RELAY_HOSTNAME: нужен hostname без схемы и пути — сигнал выключен")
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
