"""Сборка sync-config.js: копия в Neon и необязательный сигнал наставнику.

URL берётся только из env. Bearer в браузерный конфиг не попадает никогда (его знает
реле), в stdout секретов нет. Без PROGRESS_PING_URL сигнал выключен. Хост сигнала —
реле devops-path-relay*.onrender.com или api2.cursor.sh, и только если он есть в CSP connect-src.

Запуск: python tools/test_sync_config.py
"""
import importlib
import json
import os
import pathlib
import re
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "site/assets/js/sync-config.js"
token = "ping-test-token"
relay = "https://devops-path-relay.onrender.com/signal"
good = relay + "?v=1"
old = "https://api2.cursor.sh/mentor/ping?token=" + token

sys.path.insert(0, str(root / "tools"))


def run(env):
    out.parent.mkdir(parents=True, exist_ok=True)
    e = os.environ.copy()
    for k in ("PROGRESS_WRITER_URI", "PROGRESS_PING_URL", "PROGRESS_PING_BEARER"):
        e.pop(k, None)
    e.update(env)
    p = subprocess.run([sys.executable, str(root / "tools/write_sync_config.py")], cwd=root, env=e, capture_output=True, text=True)
    assert p.returncode == 0, p.stderr + p.stdout
    text = out.read_text(encoding="utf-8")
    assert token not in p.stdout and token not in p.stderr, "токен попал в вывод сборки"
    assert good not in p.stdout, "полный URL с секретом в query попал в вывод"
    return p.stdout, text


def ping_line(text):
    m = re.search(r"^window\.DP_PING = (.*);$", text, re.M)
    assert m, "нет строки window.DP_PING\n" + text
    return json.loads(m.group(1))


# Импорт не должен требовать собранный сайт: функция решает, включать ли сигнал.
out.parent.mkdir(parents=True, exist_ok=True)
w = importlib.import_module("write_sync_config")
csp_off = "connect-src 'self' https://api.github.com"
csp_on = csp_off + " https://api2.cursor.sh https://devops-path-relay.onrender.com"
assert w.ping_cfg("", "", csp_on) is None
assert w.ping_cfg("https://api2.cursor.sh/hook", token, csp_off) is None
assert w.ping_cfg("http://api2.cursor.sh/hook", "", csp_on) is None
assert w.ping_cfg("https://user:pw@api2.cursor.sh/hook", "", csp_on) is None
assert w.ping_cfg("https://api2.cursor.sh.evil/hook", "", csp_on) is None
assert w.ping_cfg("https://evil.example/hook", token, csp_on) is None
assert w.ping_cfg(old, token, csp_on) == {"url": old}, "bearer в конфиг не попадает"
assert w.ping_cfg(good, token, csp_on) == {"url": good}
assert w.ping_cfg(relay, "", csp_on) == {"url": relay}
assert w.ping_cfg(relay, "", csp_off) is None
assert w.ping_cfg("https://devops-path-relay.onrender.com.evil/signal", "", csp_on) is None
assert w.ping_cfg("https://evil-devops-path-relay.onrender.com/signal", "", csp_on) is None
assert w.ping_cfg("http://devops-path-relay.onrender.com/signal", "", csp_on) is None
assert w.ping_cfg("https://api2.cursor.sh/hook", "", csp_on) == {"url": "https://api2.cursor.sh/hook"}
assert w.ping_cfg("https://api2.cursor.sh:443:443/hook", "", csp_on) is None

try:
    stdout, text = run({})
    assert "window.DP_SYNC = null;" in text
    assert ping_line(text) is None
    assert "выключен" in stdout

    stdout, text = run({"PROGRESS_PING_URL": good, "PROGRESS_PING_BEARER": token})
    assert ping_line(text) == {"url": good}
    assert token not in text, "Bearer попал в публичный конфиг"
    assert "window.DP_SYNC = null;" in text
    assert "devops-path-relay.onrender.com" in stdout
    assert "игнорируется" in stdout

    stdout, text = run({"PROGRESS_PING_URL": relay})
    assert ping_line(text) == {"url": relay}


    for bad in (
        "https://evil.example/hook",
        "https://api2.cursor.sh/hook",  # хоста нет в CSP: браузер всё равно не пустит
        "http://devops-path-relay.onrender.com/signal",
        "https://user:pw@" + "devops-path-relay.onrender.com/signal",
        "https://devops-path-relay.onrender.com.evil/signal",
        "https://devops-path-relay.onrender.com:443:443/signal",
    ):
        stdout, text = run({"PROGRESS_PING_URL": bad, "PROGRESS_PING_BEARER": token})
        assert ping_line(text) is None, bad
        assert token not in text
finally:
    run({})

print("OK: сигнал только для реле курса или api2.cursor.sh, без env выключен, токен не печатается и в браузер не попадает")
