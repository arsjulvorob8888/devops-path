"""Заголовки безопасности в render.yaml (Render) и nginx/site.conf (образ) должны совпадать.

Сайт ищется по runtime: static. Реле в том же Blueprint идёт вторым и заголовков сайта не задаёт.
"""
import pathlib, re, sys
import yaml  # PyYAML ставится вместе с mkdocs

root = pathlib.Path(__file__).resolve().parent.parent
services = yaml.safe_load((root / "render.yaml").read_text(encoding="utf-8"))["services"]
static = [s for s in services if s.get("runtime") == "static"]
if len(static) != 1:
    print("в render.yaml должен быть ровно один сервис runtime: static")
    sys.exit(1)
svc = static[0]
render = {h["name"].lower(): h["value"] for h in svc.get("headers", []) if h["path"] == "/*"}
conf = (root / "nginx/site.conf").read_text(encoding="utf-8")
nginx = {k.lower(): v for k, v in re.findall(r'add_header\s+(\S+)\s+"([^"]*)"\s+always;', conf)}
need = {"content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy"}
errors = [f"нет заголовка {h} в render.yaml" for h in sorted(need - render.keys())]
errors += [f"{h}: render.yaml «{v}» ≠ nginx «{nginx.get(h)}»" for h, v in render.items() if nginx.get(h) != v]
errors += [f"{h} есть в nginx, но нет в render.yaml" for h in sorted(nginx.keys() - render.keys())]
csp = render.get("content-security-policy", "")
for bad in ("*", "'unsafe-eval'", "http:"):
    if bad in csp.split(): errors.append(f"CSP: слишком широкий источник {bad}")
if "object-src 'none'" not in csp or "frame-ancestors 'none'" not in csp:
    errors.append("CSP: нужны object-src 'none' и frame-ancestors 'none'")
print("\n".join(errors) or f"OK: {len(render)} заголовков совпадают")
sys.exit(1 if errors else 0)
