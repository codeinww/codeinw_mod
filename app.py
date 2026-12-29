"""codeinw entry. Loads app parts as one program."""
from pathlib import Path
_parts = sorted(Path(__file__).parent.glob("app_part_*.py"))
_src = "\n".join(p.read_text(encoding="utf-8") for p in _parts)
exec(compile(_src, str(Path(__file__).resolve()), "exec"), {"__name__": "__main__", "__file__": __file__})
