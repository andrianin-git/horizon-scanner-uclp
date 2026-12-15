"""A Lagebericht shaped exactly like the live one, citing only ids from its input and
using no figure the input does not contain. Deterministic: no key, no model, no money."""
from __future__ import annotations


def _headlines(signals: list[dict]) -> str:
    return "; ".join(f"„{s['headline_de']}“" for s in signals)


def mock_report(inputs: dict) -> dict:
    signals: list[dict] = inputs["signals"]
    questions: list[dict] = inputs["questions"]
    events: list[dict] = inputs["events"]
    top = signals[:3]

    by_layer: dict[str, list[dict]] = {}
    for s in signals:
        by_layer.setdefault(s["layer"], []).append(s)

    evidenced = [q for q in questions if q["judgements"]]
    q_out = [
        {"question_id": q["id"], "movement": q["movement"],
         "note_de": f"[mock] Belege dieser Woche zu: {q['title_de']}",
         "judgement_ids": [j["id"] for j in q["judgements"]]}
        for q in evidenced
    ]
    busiest = max(evidenced, key=lambda q: len(q["judgements"]), default=None)

    if busiest is not None:
        second_de = f"Unter den Beobachtungsfragen ist diese Woche „{busiest['title_de']}“ am stärksten belegt."
    else:
        second_de = "Zu den Beobachtungsfragen gab es diese Woche keine neuen Belege."

    return {
        "lead_de": f"[mock] Diese Woche oben: {_headlines(top)}. "
                   "ANTHROPIC_API_KEY setzen für einen analytisch verfassten Lagebericht.",
        "questions": q_out,
        "sections": [
            {"layer": layer, "items": [
                {"signal_id": s["id"], "note_de": f"[mock] {s['headline_de'][:120]}"}
                for s in items[:5]
            ]}
            for layer, items in by_layer.items()
        ],
        "chains": [],
        "watch": [{"event_id": e["id"], "why_de": "[mock] in den nächsten 30 Tagen"} for e in events[:5]],
        "weekly_note_de": f"[mock] Diese Woche sah der Scanner unter anderem: {_headlines(top)}.\n\n{second_de}",
        "weekly_note_signal_ids": [s["id"] for s in top],
    }
