"""The profile is the only place a scanner's domain lives. These tests guard the loader
and the two things a public deployment must not get wrong."""
from pathlib import Path

import pytest
import yaml

from scanner import profile
from scanner.config import Settings

WORLD = Path(__file__).resolve().parent / "fixtures" / "world"
SHIPPED = Path(__file__).resolve().parents[2] / "data"

MINIMAL = {
    "scanner": {"name": "Test", "subject": "x", "focus": "y", "readers": "z"},
    "layers": [{"code": "a", "label": "A"}],
    "scopes": ["local"],
    "topics": [{"family": "f", "label": "F", "topics": [{"code": "t", "label": "Thema & Sache"}]}],
}


def test_minimal_profile_loads_with_neutral_defaults():
    p = profile.parse_profile(MINIMAL)
    assert p.name == "Test" and [layer.code for layer in p.layers] == ["a"]
    assert p.local_scopes == () and p.always_judged_layers == ()
    assert p.weekly_note.label == "Wochennotiz"
    # Wrong: a topic without keywords that can never fire in mock mode.
    assert p.topics[0].keywords == ("thema", "sache")
    assert p.mock.not_a_signal is None and p.mock.signal_types is None


@pytest.mark.parametrize("mutate, needle", [
    (lambda d: d["scanner"].pop("subject"), "scanner.subject"),
    (lambda d: d.update(layers=[]), "at least one layer"),
    (lambda d: d.update(layers=[{"code": "Ebene Eins", "label": "x"}]), "lower-case"),
    (lambda d: d.update(layers=[{"code": "a", "label": "A"}, {"code": "a", "label": "B"}]), "duplicate"),
    (lambda d: d.update(scopes=[]), "at least one scope"),
    (lambda d: d.update(topics=[]), "at least one topic"),
    (lambda d: d.update(prompt={"entity_examples": {"people": "x"}}), "entity_examples"),
])
def test_a_broken_profile_is_refused_with_the_field_named(mutate, needle):
    # Wrong: a typo in the profile that only shows up weeks later as an odd prompt.
    raw = yaml.safe_load(yaml.safe_dump(MINIMAL))
    mutate(raw)
    with pytest.raises(profile.ProfileError, match=needle):
        profile.parse_profile(raw)


def test_missing_profile_file_says_what_to_do(tmp_path):
    with pytest.raises(profile.ProfileError, match="every scanner needs a profile"):
        profile.load_profile(tmp_path / "profile.yaml")


def test_the_test_world_profile_drives_the_vocabulary():
    from scanner import vocab

    p = profile.load_profile(WORLD / "profile.yaml")
    assert list(vocab.LAYERS) == [layer.code for layer in p.layers]
    assert vocab.LOCAL_SCOPES == ("gemeinde", "landkreis")
    assert set(p.always_judged_layers) == {"vergleich", "bund", "freistaat"}
    assert vocab.TOPIC_KEYWORDS["umlagen"][0] == "kreisumlage"


def test_the_shipped_template_is_a_valid_empty_scanner():
    # Wrong: a template in data/ that does not load, so a fresh clone cannot start.
    from scanner.entities import load_seed
    from scanner.questions.load import load_questions
    from scanner.questions.mock import load_rules
    from scanner.sources.catalogue import load_catalogue, load_live

    p = profile.load_profile(SHIPPED / "profile.yaml")
    assert p.layers and p.scopes and p.topics
    codes = {layer.code for layer in p.layers}
    for entry in load_catalogue(SHIPPED / "sources.yaml"):
        # The catalogue is validated against the suite's vocabulary at import, so only the
        # layer is checked here against the template's own.
        assert entry.layer in codes
    assert load_live(SHIPPED / "sources-live.json") == {}
    assert load_seed(SHIPPED / "entities.yaml") == []
    assert load_questions(SHIPPED / "questions.yaml") == []
    assert load_rules(SHIPPED / "questions.yaml") == ()


async def test_the_shipped_template_loads_into_an_empty_database(db_session):
    # Wrong: start.sh failing on a fresh clone because an empty file is not handled.
    from scanner.calendar import load_calendar
    from scanner.network.load import load_network

    assert await load_network(db_session, SHIPPED / "network.yaml") == {"edges": 0, "forums": 0, "gaps": 0}
    assert await load_calendar(db_session, SHIPPED / "calendar.yaml") == 0


def test_the_shipped_template_names_no_real_deployment():
    text = "".join(p.read_text(encoding="utf-8") for p in SHIPPED.glob("*.yaml"))
    assert "up.railway.app" not in text and "password" not in text.lower()


def test_production_refuses_default_or_short_secrets():
    # Wrong: a public instance on the default password, with buttons that spend the API key.
    assert Settings(environment="development").production_problems() == []
    assert len(Settings(environment="production").production_problems()) == 2
    weak = Settings(environment="production", app_password="kurz", secret_key="x" * 40)
    assert weak.production_problems() == ["APP_PASSWORD must be set to a password of at least 12 characters"]
    ok = Settings(environment="production", app_password="ein langes passwort", secret_key="x" * 40)
    assert ok.production_problems() == []


def test_a_plain_postgres_url_gets_the_async_driver():
    # Wrong: a host's own DATABASE_URL (postgresql://…) crashing the engine at start.
    for given in ("postgres://u:p@db.internal:5432/x", "postgresql://u:p@db.internal:5432/x",
                  "postgresql+asyncpg://u:p@db.internal:5432/x"):
        assert Settings(database_url=given).database_url == "postgresql+asyncpg://u:p@db.internal:5432/x"
