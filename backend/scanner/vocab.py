"""Controlled vocabularies. Layers, scopes and topics come from the scanner's profile
(`data/profile.yaml`); signal types, source methods, entity kinds and relation types are
part of the engine and fixed here. The extractor, the judge and the UI may not invent a
code outside these tables."""
from __future__ import annotations

from typing import NamedTuple

from scanner import profile as _profile


class Label(NamedTuple):
    de: str


_P = _profile.current()

# --- layers (a source belongs to exactly one) ---------------------------------
LAYERS: dict[str, Label] = {layer.code: Label(layer.label) for layer in _P.layers}

# --- topics, grouped under the profile's signal families ------------------------
FAMILIES: dict[str, Label] = {f.code: Label(f.label) for f in _P.families}
TOPICS: dict[str, Label] = {t.code: Label(t.label) for t in _P.topics}
TOPIC_FAMILY: dict[str, str] = {t.code: t.family for t in _P.topics}
# Mock mode only (no API key): the words that tag an item with a topic.
TOPIC_KEYWORDS: dict[str, tuple[str, ...]] = {t.code: t.keywords for t in _P.topics}

# --- signal types (the form of the development; one per signal) ---------------
SIGNAL_TYPE_LABELS: dict[str, Label] = {
    "decision": Label("Beschluss"),
    "announcement": Label("Ankündigung"),
    "budget": Label("Haushalt"),
    "funding_call": Label("Förderaufruf"),
    # openings, closures, admission stops, reduced hours
    "service_change": Label("Angebotsänderung"),
    # vacancies, leadership changes, recruitment failures
    "staffing": Label("Personal"),
    "planning": Label("Planung"),
    "disruption": Label("Störung"),
    "research": Label("Forschung"),
    "event": Label("Veranstaltung"),
    "position": Label("Positionierung"),
    "data_release": Label("Datenveröffentlichung"),
}
SIGNAL_TYPES: list[str] = list(SIGNAL_TYPE_LABELS)

# --- sources ------------------------------------------------------------------
AUTHORITY_WEIGHTS: dict[str, float] = {"high": 1.0, "medium": 0.7, "low": 0.4}
SCOPES: list[str] = [s.code for s in _P.scopes]
# Extracted first when a cycle hits its extraction cap.
LOCAL_SCOPES: tuple[str, ...] = _P.local_scopes
METHODS: list[str] = ["rss", "page", "query", "diff", "pdf", "newsletter", "api", "social"]
COLLECTED_METHODS: tuple[str, ...] = ("rss", "page", "query", "diff", "pdf")
PRIORITIES: list[str] = ["core", "thematic"]

# --- entities and the evidence graph ------------------------------------------
ENTITY_KINDS: list[str] = ["place", "organisation", "forum", "programme", "office"]
# Places are a closed set; every other kind grows as extraction meets new names.
OPEN_ENTITY_KINDS: set[str] = {"organisation", "forum", "programme", "office"}
ACTOR_KINDS: list[str] = ["authority", "provider", "forum", "church", "funder", "programme", "media", "peer", "other"]

# Direction reads "a <relation> b".
RELATIONS: dict[str, Label] = {
    "funding": Label("Förderung"),
    "commissioning": Label("Beauftragung"),
    "membership": Label("Mitgliedschaft"),
    "coordination": Label("Koordination"),
    "supervision": Label("Aufsicht"),
    "cooperation": Label("Kooperation"),
    "consultation": Label("Beratung"),
    "transfer": Label("Übertragung"),
}

# --- monitoring questions -------------------------------------------------------
DIRECTIONS: list[str] = ["for", "against"]
STRENGTH_WEIGHTS: dict[str, int] = {"weak": 1, "moderate": 2, "strong": 3}

# --- calendar -------------------------------------------------------------------
EVENT_KINDS: list[str] = ["event", "deadline", "window"]
