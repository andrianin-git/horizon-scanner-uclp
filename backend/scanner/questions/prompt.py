"""The judge prompt. The system block — rules plus the monitoring questions, rendered from
the database rows in sort order — is identical bytes on every call and carries the cache
marker; only the batch of signals goes in the user message."""
from __future__ import annotations

from collections.abc import Sequence

from scanner import profile, vocab
from scanner.db.models import Question, Signal

# Enough for the evidence of a press release or a protocol page; the validator still checks
# quotes against the full text.
ORIGINAL_TEXT_CHARS = 5000

_P = profile.current()
_NUMBER_WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight",
                 9: "nine", 10: "ten", 11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen",
                 15: "fifteen", 16: "sixteen", 17: "seventeen", 18: "eighteen", 19: "nineteen", 20: "twenty"}


def _count(n: int) -> str:
    return _NUMBER_WORDS.get(n, str(n))


def rules(n_questions: int) -> str:
    """The judge's instructions for a scanner with `n_questions` monitoring questions."""
    n = _count(n_questions)
    serve = f" All {n} serve one question: {_P.guiding_question}" if _P.guiding_question else ""
    context = f"\n{_P.context}" if _P.context else ""
    guidance = f"\n{_P.prompt.judge_guidance}" if _P.prompt.judge_guidance else ""
    return f"""You are the judge of a horizon scanner for {_P.subject}.{context}
Its readers, {_P.readers}, track {n} standing monitoring questions.{serve}

You receive a batch of signals the scanner has already extracted from its sources. For each
signal, decide which of the {n} questions it is evidence on, if any, and in which direction.

DIRECTION
Each question names a concern or a transition. "for" = the signal is evidence for it;
"against" = evidence against it or stabilising. Take the direction from the question's own
FOR and AGAINST descriptions below, never from whether the news sounds good or bad: "for"
is good news for some questions and bad news for others.

WHAT COUNTS
- Judge only what the signal text states. No outside knowledge, no inference about what will
  probably follow, no reading between the lines. Each signal stands alone: never combine two
  signals into one judgement.
- Return a judgement only where the signal is evidence for or against a question as it is
  defined: the text shows a development that matches, or is a clear instance of, that
  question's FOR or AGAINST description. Sharing a topic is not enough. An announced
  meeting is not its outcome.
- Most signals bear on zero or one question; a few on two. Returning nothing for a signal is
  common. Both errors cost the reader: a judgement on no evidence moves a question's balance
  falsely, and a missed one hides a real development from the people tracking it. Where the
  text does show a development that fits a question's FOR or AGAINST description, but only
  partly or indirectly, record it as "weak" rather than leaving it out; skip a signal only
  when it shares no more than a topic with the question.
- At most one judgement per signal and question.{guidance}

QUOTE — checked by machine: a judgement whose quote is not found verbatim in that signal's
text is discarded.
- Copy `quote` verbatim from the signal: one contiguous passage from ONE of its texts (the
  original title, the original text, the scanner headline or the scanner summary — never
  joined across two of them), character for character, at least a full clause of three words
  or more. No ellipses, no paraphrase, no translation, no corrected spelling, no added
  quotation marks.
- The quote must itself show the evidence. Quote the original title or text wherever it
  states it; quote the scanner's German headline or summary only when the original shown
  does not. The quote is in the language of the text, normally German.
- If no passage of the signal shows the evidence, return no judgement.

STRENGTH
- weak: indirect evidence, or one actor's claim, demand, fear or proposal.
- moderate: a concrete development (a post left empty, a waiting list, a service cutting
  its hours, a project extended for one more year).
- strong: a decision, a budget line, a closure or a formal agreement.
When torn between two strengths, choose the lower.

RATIONALE
rationale_de: one or two sentences in German, saying what the quoted fact is and why it
counts for or against this question as defined.
State it plainly; do not hedge and do not go beyond the text.

OUTPUT
{{"judgements": [...]}}: one entry per (signal, question) that the evidence supports, using the
signal ids of the batch (s1, s2, …). An empty list is a valid and common answer.

THE QUESTIONS
"""


def _question_block(q: Question) -> str:
    return (
        f"{q.id} — {q.title_de}\n"
        f"  Driver: {q.driver_de}\n"
        f"  FOR — „{q.for_label_de}“: {q.for_de}\n"
        f"  AGAINST — „{q.against_label_de}“: {q.against_de}"
    )


def system_text(questions: Sequence[Question]) -> str:
    ordered = sorted(questions, key=lambda q: q.sort)
    return rules(len(ordered)) + "\n\n".join(_question_block(q) for q in ordered) + "\n"


def system_blocks(questions: Sequence[Question]) -> list[dict]:
    return [{"type": "text", "text": system_text(questions), "cache_control": {"type": "ephemeral"}}]


def _clip(text: str | None, limit: int) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + " …[gekürzt]"


def _signal_block(local_id: str, s: Signal) -> str:
    src = s.source
    item = s.feed_item
    layer = f"{src.layer} — {vocab.LAYERS[src.layer].de}" if src and src.layer in vocab.LAYERS else (
        src.layer if src else "unknown")
    lines = [
        f'<signal id="{local_id}">',
        f"Source: {src.name if src else 'unknown'} (layer: {layer})",
        f"Published: {s.published_at.date().isoformat() if s.published_at else 'unknown'}",
    ]
    if item is not None:
        if item.outlet:
            lines.append(f"Outlet: {item.outlet}")
        lines.append(f"Original title: {(item.title or '').strip() or '(none)'}")
        lines.append(f"Original text:\n{_clip(item.summary, ORIGINAL_TEXT_CHARS) or '(none)'}")
    else:
        lines.append("Original: (not available)")
    lines.append(f"Scanner headline (DE): {s.headline_de}")
    if s.summary_de:
        lines.append(f"Scanner summary (DE): {s.summary_de}")
    lines.append("</signal>")
    return "\n".join(lines)


def user_message(batch: Sequence[tuple[str, Signal]]) -> str:
    head = (f"Read these {len(batch)} signals against the monitoring questions. "
            'Return {"judgements": []} if none of them is evidence on any question.\n\n')
    return head + "\n\n".join(_signal_block(lid, s) for lid, s in batch)
