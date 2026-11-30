.PHONY: install check build serve stubs
install: ; python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
stubs:   ; python3 tools/gen_stubs.py
check:   ; python3 tools/check_content.py && python3 tools/verify_predict.py
build: check ; mkdocs build --strict
serve:   ; mkdocs serve
