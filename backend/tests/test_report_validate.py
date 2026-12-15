"""The Lagebericht may only cite what it was given, and the weekly note must be the
short prose update it claims to be. Provenance is a build invariant."""
import pytest

from scanner.report.validate import ReportProvenanceError, weekly_note_paragraphs, validate_report

IDS = {"signal_ids": {"s1", "s2"}, "event_ids": {"e1"}, "judgement_ids": {"j1"}, "question_ids": {"q03", "q12"}}

GOOD = {
    "lead_de": "Zwei Entwicklungen.",
    "questions": [{"question_id": "q03", "movement": "for", "note_de": "n", "judgement_ids": ["j1"]}],
    "sections": [{"layer": "landkreis", "items": [{"signal_id": "s1", "note_de": "n"}]}],
    "chains": [{"title_de": "Umlage zu Kürzung", "signal_ids": ["s1", "s2"]}],
    "watch": [{"event_id": "e1", "why_de": "Frist"}],
    "weekly_note_de": "Diese Woche beschloss der Kreistag den Haushalt.\n\nFür die Lotsen heißt das wenig.",
    "weekly_note_signal_ids": ["s1"],
}


def _with(**kw):
    return {**GOOD, **kw}


def _problems(raw, **ids) -> str:
    with pytest.raises(ReportProvenanceError) as exc:
        validate_report(raw, **{**IDS, **ids})
    assert exc.value.problems
    return str(exc.value)


def test_accepts_valid_payload_and_returns_a_plain_dict():
    out = validate_report(GOOD, **IDS)
    assert isinstance(out, dict)
    assert out["weekly_note_signal_ids"] == ["s1"] and out["questions"][0]["judgement_ids"] == ["j1"]


def test_unknown_judgement_id_rejected():
    bad = _with(questions=[{**GOOD["questions"][0], "judgement_ids": ["j1", "j-old"]}])
    assert "j-old" in _problems(bad)


def test_unknown_question_and_unknown_movement_rejected():
    assert "q99" in _problems(_with(questions=[{**GOOD["questions"][0], "question_id": "q99"}]))
    assert "rising" in _problems(_with(questions=[{**GOOD["questions"][0], "movement": "rising"}]))


def test_unknown_ids_rejected_in_sections_chains_and_watch():
    assert "ghost" in _problems(_with(chains=[{"title_de": "x", "signal_ids": ["s1", "ghost"]}]))
    assert "s9" in _problems(_with(sections=[{"layer": "landkreis", "items": [{"signal_id": "s9", "note_de": "n"}]}]))
    assert "e9" in _problems(_with(watch=[{"event_id": "e9", "why_de": "a"}]))
    assert "media" in _problems(_with(sections=[{"layer": "media", "items": []}]))


def test_empty_weekly_note_signal_ids_rejected():
    assert "weekly_note_signal_ids" in _problems(_with(weekly_note_signal_ids=[]))


def test_weekly_note_signal_ids_must_be_input_signals():
    # Wrong: checking only non-emptiness, so the note can rest on an event or an invented id.
    assert "e1" in _problems(_with(weekly_note_signal_ids=["s1", "e1"]))


def test_one_paragraph_weekly_note_rejected():
    assert "weekly_note_de" in _problems(_with(weekly_note_de="Nur ein Absatz."))
    out = validate_report(_with(weekly_note_de="A.\n\nB."), **IDS)
    assert out["weekly_note_de"] == "A.\n\nB."


def test_five_paragraphs_is_too_many():
    assert "weekly_note_de" in _problems(_with(weekly_note_de="A.\n\nB.\n\nC.\n\nD.\n\nE."))
    assert validate_report(_with(weekly_note_de="A.\n\nB.\n\nC.\n\nD."), **IDS)


def test_paragraphs_split_on_blank_lines_not_single_newlines():
    # Wrong: counting lines — a paragraph wrapped over two lines is still one paragraph.
    assert weekly_note_paragraphs("Erster Satz\nweiter im selben Absatz.") == ["Erster Satz\nweiter im selben Absatz."]
    assert len(weekly_note_paragraphs("A.\n \n\nB.\n\n\n")) == 2
    assert "weekly_note_de" in _problems(_with(weekly_note_de="Erster Satz\nweiter im selben Absatz."))


def test_weekly_note_note_is_prose_without_headings_or_bullets():
    assert "weekly_note_de" in _problems(_with(weekly_note_de="## Diese Woche\n\nDer Kreistag tagte."))
    assert "weekly_note_de" in _problems(_with(weekly_note_de="Diese Woche:\n\n- Kreistag\n- Bezirk"))
    assert "weekly_note_de" in _problems(_with(weekly_note_de="Diese Woche:\n\n1. Kreistag tagte.\n2. Bezirk tagte."))
    # A German date opening a paragraph is not a numbered list.
    assert validate_report(_with(weekly_note_de="Der Kreistag tagte.\n\n31. Oktober ist die Antragsfrist."), **IDS)


def test_empty_text_rejected():
    assert "lead_de" in _problems(_with(lead_de=" "))
    assert "s1" in _problems(_with(sections=[{"layer": "landkreis", "items": [{"signal_id": "s1", "note_de": ""}]}]))
    assert "q03" in _problems(_with(questions=[{"question_id": "q03", "movement": "for", "note_de": " ",
                                                "judgement_ids": ["j1"]}]))
    assert "chain" in _problems(_with(chains=[{"title_de": "", "signal_ids": ["s1", "s2"]}]))
    assert "e1" in _problems(_with(watch=[{"event_id": "e1", "why_de": ""}]))


def test_german_is_all_that_is_required_and_all_that_is_kept():
    # German only: no English field is required, and a stray one is not stored with the report.
    out = validate_report(_with(lead_en="Two developments.", weekly_note_en="One paragraph."), **IDS)
    assert "lead_en" not in out and "weekly_note_en" not in out and out["lead_de"] == "Zwei Entwicklungen."


def test_wrong_shape_rejected():
    raw = dict(GOOD)
    del raw["weekly_note_de"]
    assert "weekly_note_de" in _problems(raw)


def test_numbers_in_the_weekly_note_note_must_come_from_the_input():
    # Wrong: trusting the model's figures — a weekly note to the client with an invented
    # percentage is the most damaging thing this scanner could send.
    note = "Die Kreisumlage steigt auf 52 Prozent.\n\nDas betrifft 2027."
    raw = _with(weekly_note_de=note)
    assert validate_report(raw, **IDS, numbers={"52", "2027"})
    assert "47" in _problems(_with(weekly_note_de=note.replace("52", "47")), numbers={"52", "2027"})
    # single digits are words in disguise ("zwei Signale"), not checked
    assert validate_report(_with(weekly_note_de="Zwei, 3 Signale.\n\nMehr nicht."), **IDS, numbers=set())
