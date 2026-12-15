"""The scanner's profile (`data/profile.yaml`): what it watches, for whom, and the
vocabulary it sorts the world into. Everything that makes one scanner different from
another lives in that file and its neighbours in `data/`; the code holds no domain.

The profile is read once at import. A profile that does not validate stops the process
with a message that names the field, rather than surfacing later as an odd prompt."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

_CODE = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
ENTITY_SECTIONS: tuple[str, ...] = ("places", "organisations", "forums", "programmes", "offices")


class ProfileError(ValueError):
    pass


@dataclass(frozen=True)
class Layer:
    code: str
    label: str
    # Judged against the monitoring questions whatever their relevance score (upstream
    # levels and peer cases score low on relevance by construction).
    always_judged: bool = False


@dataclass(frozen=True)
class Scope:
    code: str
    # Local scopes are extracted first when a cycle hits its extraction cap.
    local: bool = False


@dataclass(frozen=True)
class Topic:
    code: str
    label: str
    family: str
    # Mock mode only: lower-cased words that tag an item with this topic.
    keywords: tuple[str, ...] = ()


@dataclass(frozen=True)
class Family:
    code: str
    label: str


@dataclass(frozen=True)
class WeeklyNote:
    label: str = "Wochennotiz"
    # Shown above the note in the interface.
    caption: str = ""
    # How the report prompt refers to the person the note is written for.
    recipient: str = "the scanner's readers"


@dataclass(frozen=True)
class Search:
    country: str = "DE"
    region: str | None = None
    city: str | None = None
    timezone: str = "Europe/Berlin"


@dataclass(frozen=True)
class Prompt:
    """Optional sharpening of the model prompts. Every field has a neutral default."""
    signals: tuple[str, ...] = ()
    signal_scope: str = ""
    not_signals: str = ""
    relevance_high: str = "directly about the scanner's focus"
    relevance_medium: str = "a wider development with a clear effect on the focus"
    consequence: str = ("A binding decision, a budget or funding change, something opening or closing = 0.8+; "
                        "a single event or a small step = 0.3; a routine notice = 0.1.")
    entity_examples: dict[str, str] = field(default_factory=dict)
    chain_examples: str = ""
    judge_guidance: str = ""
    scout_sources: str = ""
    scout_never: str = ""
    scout_name_example: str = ""


@dataclass(frozen=True)
class Mock:
    """Keyword rules for mock mode (no API key). None = the built-in German defaults."""
    not_a_signal: tuple[str, ...] | None = None
    forward: tuple[str, ...] | None = None
    signal_types: tuple[tuple[str, tuple[str, ...]], ...] | None = None


@dataclass(frozen=True)
class Profile:
    name: str
    region: str
    subtitle: str
    subject: str
    focus: str
    context: str
    readers: str
    guiding_question: str
    change: str
    layers: tuple[Layer, ...]
    scopes: tuple[Scope, ...]
    families: tuple[Family, ...]
    topics: tuple[Topic, ...]
    prompt: Prompt
    weekly_note: WeeklyNote
    search: Search
    mock: Mock

    @property
    def local_scopes(self) -> tuple[str, ...]:
        return tuple(s.code for s in self.scopes if s.local)

    @property
    def always_judged_layers(self) -> tuple[str, ...]:
        return tuple(layer.code for layer in self.layers if layer.always_judged)


def _text(raw: dict, key: str, where: str, *, required: bool = False, default: str = "") -> str:
    value = raw.get(key)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            raise ProfileError(f"{where}.{key} is required")
        return default
    if not isinstance(value, (str, int, float)):
        raise ProfileError(f"{where}.{key} must be text")
    return " ".join(str(value).split()) if key != "judge_guidance" else str(value).strip()


def _code(value: Any, where: str) -> str:
    if not isinstance(value, str) or not _CODE.match(value):
        raise ProfileError(f"{where}: code {value!r} must be lower-case letters, digits and hyphens (max 32)")
    return value


def _unique(codes: list[str], where: str) -> None:
    dupes = sorted({c for c in codes if codes.count(c) > 1})
    if dupes:
        raise ProfileError(f"{where}: duplicate code(s) {dupes}")


def _words(value: Any, where: str) -> tuple[str, ...]:
    if value is None:
        return ()
    if not isinstance(value, list) or not all(isinstance(w, str) for w in value):
        raise ProfileError(f"{where} must be a list of words")
    return tuple(w.lower() for w in value if w.strip())


def _default_keywords(label: str) -> tuple[str, ...]:
    """Without keywords a topic still fires in mock mode on the words of its own label."""
    parts = re.split(r"[,&/()]| und ", label.lower())
    return tuple(p.strip() for p in parts if len(p.strip()) >= 4)


def parse_profile(raw: Any, source: str = "profile.yaml") -> Profile:
    if not isinstance(raw, dict):
        raise ProfileError(f"{source}: expected a mapping")
    s = raw.get("scanner")
    if not isinstance(s, dict):
        raise ProfileError(f"{source}: missing the `scanner` section")

    layers = []
    for i, item in enumerate(raw.get("layers") or []):
        where = f"layers[{i}]"
        if not isinstance(item, dict):
            raise ProfileError(f"{where} must be a mapping with code and label")
        layers.append(Layer(_code(item.get("code"), where), _text(item, "label", where, required=True),
                            bool(item.get("always_judged", False))))
    if not layers:
        raise ProfileError(f"{source}: at least one layer is required")
    _unique([layer.code for layer in layers], "layers")

    scopes = []
    for i, item in enumerate(raw.get("scopes") or []):
        where = f"scopes[{i}]"
        if isinstance(item, str):
            item = {"code": item}
        if not isinstance(item, dict):
            raise ProfileError(f"{where} must be a code or a mapping with code")
        scopes.append(Scope(_code(item.get("code"), where), bool(item.get("local", False))))
    if not scopes:
        raise ProfileError(f"{source}: at least one scope is required")
    _unique([sc.code for sc in scopes], "scopes")

    families, topics = [], []
    for i, fam in enumerate(raw.get("topics") or []):
        where = f"topics[{i}]"
        if not isinstance(fam, dict):
            raise ProfileError(f"{where} must be a family: code, label and its topics")
        fcode = _code(fam.get("family"), where)
        families.append(Family(fcode, _text(fam, "label", where, required=True)))
        for j, t in enumerate(fam.get("topics") or []):
            twhere = f"{where}.topics[{j}]"
            if not isinstance(t, dict):
                raise ProfileError(f"{twhere} must be a mapping with code and label")
            label = _text(t, "label", twhere, required=True)
            keywords = _words(t.get("keywords"), f"{twhere}.keywords") or _default_keywords(label)
            topics.append(Topic(_code(t.get("code"), twhere), label, fcode, keywords))
    if not topics:
        raise ProfileError(f"{source}: at least one topic is required")
    _unique([f.code for f in families], "topics (families)")
    _unique([t.code for t in topics], "topics")

    p = raw.get("prompt") or {}
    if not isinstance(p, dict):
        raise ProfileError("prompt must be a mapping")
    examples = p.get("entity_examples") or {}
    if not isinstance(examples, dict) or set(examples) - set(ENTITY_SECTIONS):
        raise ProfileError(f"prompt.entity_examples: keys must be among {list(ENTITY_SECTIONS)}")
    defaults = Prompt()
    prompt = Prompt(
        signals=tuple(" ".join(str(x).split()) for x in (p.get("signals") or [])),
        signal_scope=_text(p, "signal_scope", "prompt"),
        not_signals=_text(p, "not_signals", "prompt"),
        relevance_high=_text(p, "relevance_high", "prompt", default=defaults.relevance_high),
        relevance_medium=_text(p, "relevance_medium", "prompt", default=defaults.relevance_medium),
        consequence=_text(p, "consequence", "prompt", default=defaults.consequence),
        entity_examples={k: " ".join(str(v).split()) for k, v in examples.items()},
        chain_examples=_text(p, "chain_examples", "prompt"),
        judge_guidance=_text(p, "judge_guidance", "prompt"),
        scout_sources=_text(p, "scout_sources", "prompt"),
        scout_never=_text(p, "scout_never", "prompt"),
        scout_name_example=_text(p, "scout_name_example", "prompt"),
    )

    n = raw.get("weekly_note") or {}
    note = WeeklyNote(
        label=_text(n, "label", "weekly_note", default=WeeklyNote.label),
        caption=_text(n, "caption", "weekly_note"),
        recipient=_text(n, "recipient", "weekly_note", default=WeeklyNote.recipient),
    )

    se = raw.get("search") or {}
    search = Search(
        country=_text(se, "country", "search", default=Search.country),
        region=_text(se, "region", "search") or None,
        city=_text(se, "city", "search") or None,
        timezone=_text(se, "timezone", "search", default=Search.timezone),
    )

    m = raw.get("mock") or {}
    types = m.get("signal_types")
    if types is not None and not isinstance(types, dict):
        raise ProfileError("mock.signal_types must map a signal type to its words")
    mock = Mock(
        not_a_signal=_words(m.get("not_a_signal"), "mock.not_a_signal") if "not_a_signal" in m else None,
        forward=_words(m.get("forward"), "mock.forward") if "forward" in m else None,
        signal_types=tuple((k, _words(v, f"mock.signal_types.{k}")) for k, v in types.items()) if types else None,
    )

    return Profile(
        name=_text(s, "name", "scanner", required=True),
        region=_text(s, "region", "scanner"),
        subtitle=_text(s, "subtitle", "scanner"),
        subject=_text(s, "subject", "scanner", required=True),
        focus=_text(s, "focus", "scanner", required=True),
        context=_text(s, "context", "scanner"),
        readers=_text(s, "readers", "scanner", required=True),
        guiding_question=_text(s, "guiding_question", "scanner"),
        change=_text(s, "change", "scanner"),
        layers=tuple(layers), scopes=tuple(scopes), families=tuple(families), topics=tuple(topics),
        prompt=prompt, weekly_note=note, search=search, mock=mock,
    )


def load_profile(path: str | Path) -> Profile:
    path = Path(path)
    if not path.exists():
        raise ProfileError(f"{path} not found: every scanner needs a profile (see data/profile.yaml in the repository)")
    try:
        raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        raise ProfileError(f"{path}: not valid YAML ({exc})") from exc
    return parse_profile(raw, str(path))


@lru_cache
def current() -> Profile:
    from scanner.config import settings

    return load_profile(settings.resolved_data_dir() / "profile.yaml")
