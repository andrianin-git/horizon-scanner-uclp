"""The extraction prompt. The vocabulary block is identical bytes on every call and
sits first so it can be cached (it may stay under the model's minimum cacheable
prefix; priced in)."""
from __future__ import annotations

from scanner import profile, vocab
from scanner.config import settings
from scanner.db.models import FeedItem, Source

_TOPIC_LINES = "\n".join(
    f"  {vocab.FAMILIES[fam].de} ({fam}):\n" + "\n".join(
        f"    {code} — {vocab.TOPICS[code].de}"
        for code, f in vocab.TOPIC_FAMILY.items() if f == fam)
    for fam in vocab.FAMILIES
)
_TYPE_LINES = "\n".join(f"  {t} — {vocab.SIGNAL_TYPE_LABELS[t].de}" for t in vocab.SIGNAL_TYPES)
_RELATION_LINES = ", ".join(vocab.RELATIONS)

_P = profile.current()


def _intro() -> str:
    lines = [f"You are the extraction analyst of a horizon scanner for {_P.subject}."]
    if _P.context:
        lines.append(_P.context)
    readers = f"Readers are {_P.readers}"
    readers += f" working on one question: {_P.guiding_question}" if _P.guiding_question else "."
    lines.append(readers)
    if _P.change:
        lines.append(f'So "change" means {_P.change} — not general news.')
    lines.append("Sources are mostly German.")
    return "\n".join(lines)


def _signals() -> str:
    if not _P.prompt.signals:
        return ("You read ONE item from a feed, list page, PDF or page diff and decide whether it carries a\n"
                "signal: a specific, checkable development that bears on the subject above — a decision, a\n"
                "budget, a rule, a staffing or service change, a body forming or dissolving, a funding call, a\n"
                "data release.")
    out = ("You read ONE item from a feed, list page, PDF or page diff and decide whether it carries a\n"
           "signal: a specific, checkable development such as\n")
    out += "\n".join(f"- {line.rstrip(';.')};" for line in _P.prompt.signals).rstrip(";") + "."
    if _P.prompt.signal_scope:
        out += "\n" + _P.prompt.signal_scope
    return out


def _not_signals() -> str:
    listed = _P.prompt.not_signals.rstrip(".") if _P.prompt.not_signals else (
        "listings and announcements with no bearing on the subject, opinion without a development, "
        "generic news with no effect on the scanner's focus")
    return f"NOT signals: {listed}. Most items are not\nsignals; a thin accurate day beats a padded one."


_ENTITY_DEFAULTS = {
    "places": "the geographic units the scanner covers, as written in the source",
    "organisations": "authorities, providers, associations, companies",
    "forums": "committees, councils, networks, round tables, working groups",
    "programmes": "funding programmes, projects, schemes",
    "offices": 'roles such as "Bürgermeister", "Geschäftsführung", "Amtsleitung"',
}


def _entity(kind: str) -> str:
    return _P.prompt.entity_examples.get(kind) or _ENTITY_DEFAULTS[kind]


SYSTEM_TEXT = f"""{_intro()}

{_signals()}

{_not_signals()}

Write headline and summary in German. State what happened; no hedging.

TOPICS — tag every topic that genuinely applies, from this list only (grouped by family):
{_TOPIC_LINES}

SIGNAL TYPE — the form of the development, one of:
{_TYPE_LINES}
service_change covers openings, closures, admission stops and reduced hours; staffing covers
vacancies, leadership changes and recruitment failures.

SCORES (0–1):
- regional_relevance: how specifically this concerns {_P.focus}. 1.0 = {_P.prompt.relevance_high};
  0.5 = {_P.prompt.relevance_medium}; 0.1 = generic.
- consequence: consequence for {_P.focus}.
  {_P.prompt.consequence}
- forward_lag: how far ahead of the decision this sits. 0.1 = retrospective report of
  something completed; 0.4 = ongoing situation; 0.7 = announced future action with a date;
  1.0 = proposal, funding call, consultation, draft budget or agenda item BEFORE the decision.

ENTITIES — use the names as written in the source:
- places: {_entity("places")};
- organisations: {_entity("organisations")};
- forums: {_entity("forums")};
- programmes: {_entity("programmes")};
- offices: {_entity("offices")}.
  NEVER a personal name: write the office, not the person who holds it. A person who holds
  no office is not an entity at all.

RELATIONS — only relations the text itself states between two named actors (organisations,
forums, programmes or offices), read "a <relation> b", relation one of: {_RELATION_LINES}.
Give the verbatim phrase of the text that states it as quote. Do not infer relations the
text does not state; most items have none.

ITEM DATE: the date the item itself states for its publication, or failing that for the
development it reports ("ab dem 10. Dezember 2023", "Sitzung vom 8. März 2026"). List pages
often keep years of archive, so this date decides whether an item is news at all.
YYYY-MM-DD; a month or year alone → the first day of it; nothing stated → null.

EVENTS AND DEADLINES: extract every dated event (meeting, conference, consultation,
information evening) and every deadline (application, consultation close).
A deadline is a separate field from the event's start date; an item may carry a deadline
with no event date at all. Dates as YYYY-MM-DD; unknown → null.
"""

SYSTEM: list[dict] = [{"type": "text", "text": SYSTEM_TEXT, "cache_control": {"type": "ephemeral"}}]


def _truncate(text: str | None, limit: int = 6000) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + " …[truncated]"


def user_message(item: FeedItem, source: Source) -> str:
    published = item.published_at.date().isoformat() if item.published_at else "unknown"
    # A PDF's text is already capped at collection; cutting it again here would hide most of a protocol.
    limit = settings.max_pdf_chars if source.method == "pdf" else 6000
    outlet = f"OUTLET: {item.outlet}\n" if item.outlet else ""
    return (
        f"SOURCE: {source.name} (layer: {source.layer}; authority: {source.authority}; "
        f"scope: {source.scope})\n"
        f"{outlet}"
        f"PUBLISHED: {published}\n"
        f"URL: {item.url}\n"
        f"TITLE: {item.title}\n\n"
        f"TEXT:\n{_truncate(item.summary, limit)}"
    )
