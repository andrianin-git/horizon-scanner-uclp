"""The judge's structured-output schema. Built once per run from the loaded questions, so
it is identical bytes on every call of that run. No minimum/maximum/minItems/maxItems —
structured outputs reject them; the validator enforces everything the schema cannot."""
from __future__ import annotations

from collections.abc import Iterable

from scanner import vocab


def judge_schema(question_ids: Iterable[str]) -> dict:
    judgement = {
        "type": "object",
        "properties": {
            "signal_id": {"type": "string", "description": "The id of the signal as given in the batch (s1, s2, …)"},
            "question_id": {"type": "string", "enum": sorted(question_ids)},
            # The evidence comes before the verdict, so the verdict is written from the quote.
            "quote": {"type": "string",
                      "description": "A contiguous passage copied verbatim from the signal's text that itself shows the evidence"},
            "direction": {"type": "string", "enum": list(vocab.DIRECTIONS),
                          "description": "for = evidence for the concern or transition; against = evidence against / stabilising"},
            "strength": {"type": "string", "enum": list(vocab.STRENGTH_WEIGHTS)},
            "rationale_de": {"type": "string", "description": "Ein bis zwei Sätze, Deutsch"},
        },
        "required": ["signal_id", "question_id", "quote", "direction", "strength", "rationale_de"],
        "additionalProperties": False,
    }
    return {
        "type": "object",
        "properties": {"judgements": {"type": "array", "items": judgement}},
        "required": ["judgements"],
        "additionalProperties": False,
    }
