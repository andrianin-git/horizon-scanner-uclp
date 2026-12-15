"""data/questions.yaml → the questions table. Any number of questions, ids q01, q02, …,
each with every field filled; anything else is refused at load time, not discovered in the UI.
An empty file is a scanner without monitoring questions: it still collects, extracts and reports."""
from __future__ import annotations

import re
from pathlib import Path

import yaml
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from scanner.db.models import Question

_ID = re.compile(r"^q\d{2}$")

FIELDS: tuple[str, ...] = (
    "title_de", "driver_de", "sources_de",
    "for_label_de", "for_de",
    "against_label_de", "against_de",
)


def load_questions(path: str | Path) -> list[dict]:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise ValueError(f"{path}: expected a list of questions")
    ids = [str(q.get("id", "")) if isinstance(q, dict) else "" for q in raw]
    bad = sorted({i for i in ids if not _ID.match(i)})
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if bad or dupes:
        raise ValueError(f"{path}: question ids must be q01, q02, … once each (malformed {bad}, duplicates {dupes})")
    out: list[dict] = []
    for q in raw:
        blank = [f for f in FIELDS if not isinstance(q.get(f), str) or not q[f].strip()]
        if blank:
            raise ValueError(f"{path}: {q['id']} has empty or missing {', '.join(blank)}")
        mock = q.get("mock")
        if mock is not None and not isinstance(mock, dict):
            raise ValueError(f"{path}: {q['id']}.mock must be a mapping (topic, cues, default)")
        out.append({"id": q["id"], "sort": int(q["id"][1:]), **{f: q[f].strip() for f in FIELDS}})
    return sorted(out, key=lambda q: q["sort"])


async def upsert_questions(session: AsyncSession, items: list[dict]) -> int:
    """Insert or update by id; never deletes (judgements reference the rows). Returns the
    number of questions created."""
    existing = {q.id: q for q in (await session.execute(select(Question))).scalars()}
    created = 0
    for item in items:
        row = existing.get(item["id"])
        if row is None:
            row = Question(id=item["id"])
            session.add(row)
            created += 1
        row.sort = item["sort"]
        for f in FIELDS:
            setattr(row, f, item[f])
    await session.commit()
    return created
