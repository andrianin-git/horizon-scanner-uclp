"""Digest payload shape — the same from Claude and from the mock."""
from __future__ import annotations

from scanner import vocab

DIGEST_SCHEMA = {
    "type": "object",
    "properties": {
        "lead_de": {"type": "string", "description": "3–4 sentences: what moved this cycle and why it matters for the scanner's readers. German."},
        "sections": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "layer": {"type": "string", "enum": list(vocab.LAYERS)},
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "signal_id": {"type": "string"},
                                "note_de": {"type": "string", "description": "One or two sentences, German: why this matters, not a restatement."},
                            },
                            "required": ["signal_id", "note_de"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["layer", "items"],
                "additionalProperties": False,
            },
        },
        "chains": {
            "type": "array",
            "description": "Cross-layer links the analyst sees between signals: a change at one level that shows up at another.",
            "items": {
                "type": "object",
                "properties": {
                    "title_de": {"type": "string"},
                    "signal_ids": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["title_de", "signal_ids"],
                "additionalProperties": False,
            },
        },
        "watch": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "event_id": {"type": "string"},
                    "why_de": {"type": "string"},
                },
                "required": ["event_id", "why_de"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["lead_de", "sections", "chains", "watch"],
    "additionalProperties": False,
}
