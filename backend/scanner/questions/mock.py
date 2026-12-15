"""Deterministic stand-in for the judge when no API key is set: a few trigger phrases per
question, read from the optional `mock:` block of each question in data/questions.yaml.
The quote is the sentence of the signal text that holds the deciding phrase, so mock
judgements pass the same provenance check as live ones. Strength is always moderate. Good
enough to exercise the pipeline and the UI; not an analyst. A question without a `mock:`
block is simply never judged in mock mode."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import yaml

from scanner import vocab
from scanner.config import settings


@dataclass(frozen=True)
class _Rule:
    question_id: str
    # The signal must mention one of these to bear on the question at all.
    topic: tuple[str, ...]
    # Checked in order; the first group with a hit decides the direction.
    cues: tuple[tuple[str, tuple[str, ...]], ...] = field(default=())
    # Direction when the topic matches and no cue does; None = no judgement.
    default: str | None = None


def _lower(words) -> tuple[str, ...]:
    return tuple(str(w).lower() for w in (words or []) if str(w).strip())


def load_rules(path: str | Path) -> tuple[_Rule, ...]:
    path = Path(path)
    if not path.exists():
        return ()
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or []
    rules: list[_Rule] = []
    for q in raw:
        mock = q.get("mock") if isinstance(q, dict) else None
        if not isinstance(mock, dict) or not mock.get("topic"):
            continue
        cues = []
        for cue in mock.get("cues") or []:
            if cue.get("direction") not in vocab.DIRECTIONS:
                raise ValueError(f"{path}: {q['id']}.mock.cues: direction must be one of {vocab.DIRECTIONS}")
            cues.append((cue["direction"], _lower(cue.get("words"))))
        default = mock.get("default")
        if default is not None and default not in vocab.DIRECTIONS:
            raise ValueError(f"{path}: {q['id']}.mock.default must be one of {vocab.DIRECTIONS}")
        rules.append(_Rule(str(q["id"]), _lower(mock["topic"]), tuple(cues), default))
    return tuple(rules)


@lru_cache
def _rules() -> tuple[_Rule, ...]:
    return load_rules(settings.resolved_data_dir() / "questions.yaml")


def _hit(phrase: str, text: str) -> bool:
    # At the start of a word: "takt" must not fire inside "Kontakt", nor "befristet" inside "unbefristet".
    return re.search(r"(?<!\w)" + re.escape(phrase), text) is not None


def _sentences(text: str) -> list[str]:
    out: list[str] = []
    for line in text.splitlines():
        out.extend(s.strip() for s in line.split(". ") if s.strip())
    return out


def _sentence_with(phrases: tuple[str, ...], sentences: list[str]) -> str | None:
    for s in sentences:
        low = s.lower()
        if any(_hit(p, low) for p in phrases):
            return s
    return None


def _judge_one(signal_id: str, text: str) -> list[dict]:
    low = text.lower()
    sentences = _sentences(text)
    out = []
    for rule in _rules():
        if not any(_hit(p, low) for p in rule.topic):
            continue
        direction, phrases = rule.default, rule.topic
        for d, cue_words in rule.cues:
            if any(_hit(c, low) for c in cue_words):
                direction, phrases = d, cue_words
                break
        if direction is None:
            continue
        quote = _sentence_with(phrases, sentences) or _sentence_with(rule.topic, sentences)
        if not quote:
            continue
        out.append({
            "signal_id": signal_id, "question_id": rule.question_id, "direction": direction,
            "strength": "moderate", "quote": quote,
            "rationale_de": f"Testmodus: Schlüsselbegriff für {rule.question_id} im Text gefunden.",
        })
    return out


def mock_judge(signal_texts: dict[str, str]) -> dict:
    """Same shape as the live judge's payload: {"judgements": [...]}."""
    return {"judgements": [j for sid, text in signal_texts.items() for j in _judge_one(sid, text)]}
