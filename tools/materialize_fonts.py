"""Распаковать sidecar *.b64 в бинарные файлы рядом с ними (шрифты и иконки)."""
import base64
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
dirs = [root / "docs/assets/fonts", root / "docs/assets/icons"]
updated = 0
for folder in dirs:
    if not folder.is_dir():
        continue
    for src in sorted(folder.glob("*.b64")):
        dest = src.with_suffix("")  # file.woff2.b64 -> file.woff2
        data = base64.b64decode("".join(src.read_text(encoding="ascii").split()))
        if dest.is_file() and dest.read_bytes() == data:
            continue
        dest.write_bytes(data)
        updated += 1
        print(f"wrote {dest.relative_to(root)} ({len(data)} bytes)")
print(f"binaries materialized: {updated} updated")
