"""Deterministic mock extraction and digest, used when no API key is set and by
the tests. Rules, not guesses: the topic keywords of the profile, the entity dictionary,
and a not-a-signal guard. The keyword lists below are plain German defaults; a profile
replaces them in its `mock:` section and gives each topic its own `keywords`."""
from __future__ import annotations

import re
from datetime import date
from functools import lru_cache

from scanner import profile, vocab
from scanner.config import settings
from scanner.entities import load_seed
from scanner.extract.schema import EventDraft, ExtractionResult

_MOCK = profile.current().mock

# --- topic keywords (lower-cased, prefix-bounded: see _has) ---------------------
# A keyword matches at the start of a word, so compounds that END in it need their own
# entry ("kreisumlage" beside "umlage"); in return "kita" does not fire inside "Skitag".
_TOPIC_KEYWORDS: dict[str, tuple[str, ...]] = vocab.TOPIC_KEYWORDS

# Any of these and the item is not a signal, whatever else it mentions.
_NOT_A_SIGNAL: tuple[str, ...] = _MOCK.not_a_signal if _MOCK.not_a_signal is not None else (
    "fußball", "fussball", "derby", "konzert", "festival", "polizei", "unfall", "wetter", "gottesdienst")

# Ahead of the decision (forward_lag 0.7) rather than an ongoing or past matter (0.4).
_FORWARD: tuple[str, ...] = _MOCK.forward if _MOCK.forward is not None else (
    "beschließt", "plant", "soll", "künftig", "antrag", "frist")
_FORWARD_YEAR = re.compile(r"\bab 20\d\d\b")

# The form of the development; first match wins.
_TYPE_RULES: tuple[tuple[str, tuple[str, ...]], ...] = _MOCK.signal_types if _MOCK.signal_types is not None else (
    ("funding_call", ("förderaufruf", "antragsfrist", "bewerbungsfrist", "bewerbungsschluss", "förderrichtlinie",
                      "ausschreibung")),
    ("budget", ("haushalt", "nachtragshaushalt", "etat", "budget")),
    ("service_change", ("öffnungszeit", "aufnahmestopp", "warteliste", "verkürzt", "schließt", "schließung",
                        "eröffnet", "eröffnung", "neues angebot", "eingestellt")),
    ("staffing", ("personalmangel", "fachkräftemangel", "stellenanzeige", "stellenausschreibung", "nachbesetzung",
                  "vakant", "unbesetzt", "neue leitung", "leitungswechsel", "ruhestand", "nachfolger")),
    ("decision", ("beschließt", "beschluss", "beschlossen", "verabschiedet", "genehmigt", "abgelehnt")),
    ("planning", ("plant", "planung", "konzept", "entwurf")),
    ("disruption", ("ausfall", "streik", "störung", "notstand")),
    ("data_release", ("statistik", "zahlen", "bericht", "erhebung")),
    ("research", ("studie", "forschung", "untersuchung", "evaluation")),
    ("position", ("fordert", "warnt", "kritisiert", "positionspapier", "stellungnahme", "appell")),
)
for _type, _ in _TYPE_RULES:
    if _type not in vocab.SIGNAL_TYPES:
        raise profile.ProfileError(f"mock.signal_types: unknown signal type {_type!r}; expected one of {vocab.SIGNAL_TYPES}")
# A dated call is still a call, not an event.
_CALL_WORDS: tuple[str, ...] = dict(_TYPE_RULES).get("funding_call", ())

_DATE_RE = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4})")
_DEADLINE_CUES = ("anmeldeschluss", "antragsfrist", "bewerbungsfrist", "bewerbungsschluss", "einsendeschluss",
                  "frist", "bis zum", "endet am", "deadline")
_EVENT_CUES = ("sitzung", "tagt", "fachtag", "veranstaltung", "konferenz", "workshop", "infoabend",
               "informationsabend", "bürgerversammlung", "versammlung", "treffen", "forum")


def _has(text: str, kw: str) -> bool:
    """Prefix-bounded: "pflege" matches "Pflegestützpunkt" but not "Landschaftspflege"."""
    return re.search(rf"(?<![\wäöüß]){re.escape(kw.strip())}", text) is not None


def _any(text: str, kws) -> bool:
    return any(_has(text, k) for k in kws)


@lru_cache
def _dictionary() -> list[tuple[str, str, str]]:
    """[(lower-cased name or alias, kind, canonical name)] across all kinds, longest first."""
    out: list[tuple[str, str, str]] = []
    path = settings.resolved_data_dir() / "entities.yaml"
    for seed in load_seed(path) if path.exists() else []:
        for n in (seed.name, *seed.aliases):
            if len(n) >= 3:
                out.append((n.lower(), seed.kind, seed.name))
    out.sort(key=lambda t: -len(t[0]))
    return out


def _find_entities(text: str) -> dict[str, list[str]]:
    """Exact name/alias matches, word-bounded. Longest first, and a matched span is blanked
    so a town is not found again inside the longer names that contain it."""
    text = text.lower()
    found: dict[str, list[str]] = {}
    for alias, kind, name in _dictionary():
        pattern = rf"(?<![\w-]){re.escape(alias)}(?![\w-])"
        if re.search(pattern, text):
            if name not in found.setdefault(kind, []):
                found[kind].append(name)
            text = re.sub(pattern, lambda m: " " * len(m.group(0)), text)
    return found


def _dates(text: str) -> list[tuple[int, date]]:
    out: list[tuple[int, date]] = []
    for m in _DATE_RE.finditer(text):
        d, mth, y = (int(g) for g in m.groups())
        try:
            out.append((m.start(), date(y, mth, d)))
        except ValueError:
            continue
    return out


def _events(text_lower: str, text_orig: str, title: str) -> tuple[EventDraft, ...]:
    dates = _dates(text_orig)
    if not dates:
        return ()
    deadline: date | None = None
    start: date | None = None
    for pos, d in dates:
        window = text_lower[max(0, pos - 40):pos]
        if any(c in window for c in _DEADLINE_CUES):
            deadline = deadline or d
        elif start is None:
            start = d
    if start is None and deadline is None:
        return ()
    if deadline is None and not _any(text_lower, _EVENT_CUES):
        return ()
    return (EventDraft(name=title[:400], start_date=start, deadline=deadline),)


def mock_extract(title: str, summary: str, source_layer: str) -> ExtractionResult:
    text_orig = f"{title}\n{summary or ''}"
    text = text_orig.lower()

    topics = [code for code, kws in _TOPIC_KEYWORDS.items() if _any(text, kws)]
    if not topics or _any(text, _NOT_A_SIGNAL):
        return ExtractionResult(is_signal=False)

    entities = _find_entities(text_orig)
    places = entities.get("place", [])
    events = _events(text, text_orig, title)
    if any(ev.start_date for ev in events) and _any(text, _EVENT_CUES):
        stype = "event"
    else:
        stype = next((t for t, kws in _TYPE_RULES if _any(text, kws)), "announcement")
    if stype == "event" and _any(text, _CALL_WORDS):
        stype = "funding_call"  # a call with a date is still a call
    forward = _any(text, _FORWARD) or _FORWARD_YEAR.search(text) is not None

    return ExtractionResult(
        is_signal=True,
        headline_de=title.strip(),
        summary_de=(summary or "").strip()[:600],
        signal_type=stype,
        topics=tuple(topics),
        places=tuple(places),
        organisations=tuple(entities.get("organisation", [])),
        forums=tuple(entities.get("forum", [])),
        programmes=tuple(entities.get("programme", [])),
        offices=tuple(entities.get("office", [])),
        regional_relevance=1.0 if places else 0.4,
        consequence=min(1.0, 0.3 + 0.15 * len(topics)),
        forward_lag=0.7 if forward else 0.4,
        events=events,
    )


def mock_digest(signals: list[dict], events: list[dict], movers: list[dict]) -> dict:
    """A digest shaped exactly like the live one, citing only real ids."""
    by_layer: dict[str, list[dict]] = {}
    for s in signals:
        by_layer.setdefault(s["layer"], []).append(s)
    sections = [
        {"layer": layer, "items": [
            {"signal_id": s["id"], "note_de": f"[mock] {s['headline_de'][:120]}"}
            for s in items[:5]
        ]}
        for layer, items in by_layer.items()
    ]
    top = signals[:2]
    n = len(signals)
    return {
        "lead_de": f"[mock] {n} neue Signale in diesem Zyklus über {len(by_layer)} Ebenen. "
                   f"Höchster Score: {' — '.join(s['headline_de'][:70] for s in top)}. "
                   "ANTHROPIC_API_KEY setzen für ein analytisch verfasstes Lagebild.",
        "sections": sections,
        "chains": [],
        "watch": [{"event_id": e["id"], "why_de": "[mock] anstehende Frist"} for e in events[:5]],
    }
