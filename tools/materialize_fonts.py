"""Распаковать docs/assets/fonts/*.woff2.b64 в бинарные .woff2."""
import base64
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
font_dir = root / "docs/assets/fonts"
updated = 0
for src in sorted(font_dir.glob("*.woff2.b64")):
    dest = src.with_suffix("")  # file.woff2.b64 -> file.woff2
    data = base64.b64decode("".join(src.read_text(encoding="ascii").split()))
    if dest.is_file() and dest.read_bytes() == data:
        continue
    dest.write_bytes(data)
    updated += 1
    print(f"wrote {dest.relative_to(root)} ({len(data)} bytes)")
print(f"fonts materialized: {updated} updated")
