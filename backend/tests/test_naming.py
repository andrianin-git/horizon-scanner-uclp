"""The repository is a generic scanner. Nothing a user reads, and nothing shipped in data/,
may name a real deployment, and the README never carries access details."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Names of real deployments this code has run as. None of them belongs in a generic scanner.
DEPLOYMENTS = re.compile(r"Miesbach|Caritas|Rhein-Neckar|rhein-neckar|kurpfalz", re.I)


def _shipped() -> list[Path]:
    files = [ROOT / "README.md", ROOT / "frontend" / "index.html", *sorted((ROOT / "docs").rglob("*.md")),
             *sorted((ROOT / "data").glob("*"))]
    files += sorted((ROOT / "backend" / "scanner").rglob("*.py"))
    files += sorted((ROOT / "backend" / "scripts").glob("*"))
    files += sorted(p for p in (ROOT / "frontend" / "src").rglob("*") if p.suffix in {".ts", ".tsx", ".css", ".html"})
    return [p for p in files if p.is_file()]


def test_no_deployment_is_named_in_code_data_or_docs():
    # Wrong: a prompt, a label or a data file that still carries one deployment's subject,
    # so every scanner built from this repository inherits it.
    hits = [f"{p.relative_to(ROOT)}:{n}: {line.strip()}"
            for p in _shipped()
            for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1)
            if DEPLOYMENTS.search(line)]
    assert hits == []


def test_readme_publishes_no_access_details():
    # The README is public. Wrong: it carries an instance's URL or a password.
    from scanner.config import Settings

    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    assert "up.railway.app" not in readme
    assert f"APP_PASSWORD={Settings.model_fields['app_password'].default}" not in readme
