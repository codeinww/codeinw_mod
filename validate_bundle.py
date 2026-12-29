"""Syntax-check the Python fragments exactly as app.py assembles them."""
from pathlib import Path

parts_dir = Path(__file__).resolve().parent / "parts"
parts = sorted(parts_dir.glob("app_part_*.py"))
if not parts:
    raise SystemExit("No app_part_*.py fragments found")

source = "\n".join(path.read_text(encoding="utf-8") for path in parts)
compile(source, "assembled_app_parts.py", "exec")
print(f"Validated {len(parts)} application fragments.")
