"""API: auth gate, filters, score decomposition, deadlines vs dates, coverage honesty."""
from datetime import date, datetime, timedelta, timezone

import httpx
import pytest
from httpx import ASGITransport

from scanner import vocab
from scanner.config import settings
from scanner.db.engine import get_session
from scanner.db.models import (
    Cycle, Digest, Entity, Event, Signal, SignalEntity, SignalTopic, Source, Story, TrendCell, utcnow,
)


@pytest.fixture
async def seeded(db_session):
    fund = Source(slug="lk-moosbach-presse", name="Landratsamt Moosbach", layer="landkreis", authority="high",
                  scope="landkreis", method="rss", url="https://f.test/rss", collect=True)
    pol = Source(slug="wallkirchen-gemeinderat", name="Gemeinde Wallkirchen", layer="gemeinden", authority="high",
                 scope="gemeinde", method="rss", url="https://m.test/rss", collect=True)
    nl = Source(slug="sozialwerk-newsletter", name="Sozialwerk newsletter", layer="wohlfahrt", authority="high",
                scope="bezirk", method="newsletter", collect=False,
                not_collected_reason="newsletter sources are catalogued, not collected (v1)")
    db_session.add_all([fund, pol, nl])
    await db_session.flush()
    ent = Entity(slug="nachbarschaftslotsen", kind="programme", name="Interkommunale Nachbarschaftslotsen",
                 aliases=["Nachbarschaftslotsen"], seeded=True, actor_kind="programme")
    db_session.add(ent)
    await db_session.flush()
    now = utcnow()
    s1 = Signal(source_id=fund.id, headline_de="Neuer SeLA-Aufruf", signal_type="funding_call",
                authority=1.0, regional_relevance=0.6, novelty=1.0, consequence=0.7, forward_lag=1.0,
                score=0.42, published_at=now, is_founder=True)
    s2 = Signal(source_id=pol.id, headline_de="Lotsen-Förderung beschlossen", signal_type="decision",
                authority=1.0, regional_relevance=1.0, novelty=0.8, consequence=0.8, forward_lag=0.6,
                score=0.384, published_at=now - timedelta(hours=2), is_founder=True)
    s3 = Signal(source_id=fund.id, headline_de="Lotsen (Landkreis)", signal_type="decision",
                authority=1.0, regional_relevance=1.0, novelty=0.0, consequence=0.8, forward_lag=0.6,
                score=0.0, published_at=now - timedelta(hours=1), is_founder=False)
    db_session.add_all([s1, s2, s3])
    await db_session.flush()
    st1 = Story(founding_signal_id=s1.id, score=0.42, first_seen=now, last_seen=now)
    st2 = Story(founding_signal_id=s2.id, corroboration_count=1, distinct_sources=2, confidence=0.75, score=0.384,
                first_seen=now - timedelta(hours=2), last_seen=now - timedelta(hours=1))
    db_session.add_all([st1, st2])
    await db_session.flush()
    s1.story_id, s2.story_id, s3.story_id = st1.id, st2.id, st2.id
    db_session.add_all([
        SignalTopic(signal_id=s1.id, topic_code="foerderung"),
        SignalTopic(signal_id=s2.id, topic_code="verstetigung"),
        SignalEntity(signal_id=s2.id, entity_id=ent.id),
        Event(signal_id=s1.id, name="SeLA call", kind="deadline", deadline=date.today() + timedelta(days=10)),
        Event(signal_id=s2.id, name="Council session", start_date=date.today() + timedelta(days=3)),
        # A seeded calendar window carries no signal; the events API must not choke on it.
        Event(signal_id=None, origin="report", kind="window", slug="haushalte-2027", name="Haushalte 2027",
              start_date=date.today() + timedelta(days=5), end_date=date.today() + timedelta(days=120)),
        TrendCell(week=date.today() - timedelta(days=date.today().weekday()), topic="foerderung", layer="landkreis", count=3),
        TrendCell(week=date.today() - timedelta(days=date.today().weekday() + 35), topic="foerderung", layer="landkreis", count=1),
    ])
    cyc = Cycle(mode="mock", finished_at=now, signals=2, digest_ok=True)
    db_session.add(cyc)
    await db_session.flush()
    db_session.add(Digest(cycle_id=cyc.id, lead_de="Lead DE", model="mock", payload={
        "lead_de": "Lead DE",
        "sections": [{"layer": "landkreis", "items": [{"signal_id": str(s1.id), "note_de": "n"}]}],
        "chains": [], "watch": []}))
    await db_session.commit()
    return {"s1": s1, "s2": s2, "s3": s3, "ent": ent}


@pytest.fixture
async def client(db_session):
    from scanner.main import app

    async def _override():
        yield db_session

    app.dependency_overrides[get_session] = _override
    async with httpx.AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as c:
        yield c
    app.dependency_overrides.clear()


async def _login(client):
    r = await client.post("/api/login", json={"password": settings.app_password})
    assert r.status_code == 200


async def test_health_is_open_but_signals_need_a_session(client):
    assert (await client.get("/api/health")).status_code == 200
    assert (await client.get("/api/signals")).status_code == 401
    r = await client.post("/api/login", json={"password": "wrong"})
    assert r.status_code == 401


async def test_branding_is_open_and_meta_carries_the_profile(client):
    # Wrong: a sign-in page that cannot name the scanner, or an interface that hardcodes the
    # places and labels of one deployment instead of reading them from the profile.
    r = await client.get("/api/branding")
    assert r.status_code == 200 and r.json()["name"] == "Horizont-Scanner Landkreis Moosbach"
    assert set(r.json()) == {"name", "region", "subtitle"}
    await _login(client)
    meta = (await client.get("/api/meta")).json()
    assert meta["scanner"] == r.json()
    assert meta["weekly_note"]["label"] == "Freitagsnotiz"
    assert len(meta["core_places"]) == 17
    assert {"slug": "gundau", "name": "Gundau a. Tannsee", "aliases": ["Gundau", "Gundau am Tannsee"]} in meta["core_places"]


async def test_repeated_wrong_passwords_are_locked_out_then_released(client, monkeypatch):
    # Wrong: unlimited guesses at the one shared password. Also wrong: a lockout that the
    # right password cannot end once the window has passed.
    from scanner.api import auth

    monkeypatch.setattr(settings, "login_max_attempts", 3)
    for _ in range(3):
        assert (await client.post("/api/login", json={"password": "falsch"})).status_code == 401
    assert (await client.post("/api/login", json={"password": "falsch"})).status_code == 429
    assert (await client.post("/api/login", json={"password": settings.app_password})).status_code == 429
    monkeypatch.setattr(settings, "login_window_seconds", 0)
    auth._failures["127.0.0.1"].appendleft(-1.0)  # the oldest failure is now outside the window
    for attempts in auth._failures.values():
        for i in range(len(attempts)):
            attempts[i] = -1.0
    assert (await client.post("/api/login", json={"password": settings.app_password})).status_code == 200


async def test_signals_filter_by_layer_and_return_founders_only(client, seeded):
    # Wrong: returning corroborations as rows, or ignoring the layer filter.
    await _login(client)
    r = await client.get("/api/signals", params={"layer": "landkreis"})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 1 and body["items"][0]["headline_de"] == "Neuer SeLA-Aufruf"
    assert body["items"][0]["layer"] == "landkreis"
    r2 = await client.get("/api/signals")
    assert {i["headline_de"] for i in r2.json()["items"]} == {"Neuer SeLA-Aufruf", "Lotsen-Förderung beschlossen"}


async def test_signals_until_includes_the_whole_day_and_bounds_the_total(client, db_session):
    # Wrong: `until` cutting at midnight at the START of the day (losing that day's signals),
    # or filtering the page but not the total.
    src = Source(slug="lk-presse", name="Landratsamt", layer="landkreis", authority="high", scope="landkreis",
                 method="rss", url="https://u.test/rss", collect=True)
    db_session.add(src)
    await db_session.flush()
    for headline, published in (
        ("Am Vortag", datetime(2026, 3, 9, 12, 0, tzinfo=timezone.utc)),
        ("Kurz vor Mitternacht", datetime(2026, 3, 10, 23, 59, 30, tzinfo=timezone.utc)),
        ("Schlag Mitternacht", datetime(2026, 3, 11, 0, 0, tzinfo=timezone.utc)),
    ):
        db_session.add(Signal(source_id=src.id, headline_de=headline, signal_type="decision", published_at=published,
                              is_founder=True))
    await db_session.commit()
    await _login(client)
    body = (await client.get("/api/signals", params={"until": "2026-03-10"})).json()
    assert body["total"] == 2
    assert [i["headline_de"] for i in body["items"]] == ["Kurz vor Mitternacht", "Am Vortag"]
    both = (await client.get("/api/signals", params={"since": "2026-03-10", "until": "2026-03-10"})).json()
    assert both["total"] == 1 and both["items"][0]["headline_de"] == "Kurz vor Mitternacht"
    assert (await client.get("/api/signals", params={"until": "2026-03-11"})).json()["total"] == 3
    assert (await client.get("/api/signals", params={"until": "gestern"})).status_code == 422


async def test_signal_detail_has_five_factors_story_members_and_topics(client, seeded):
    await _login(client)
    r = await client.get(f"/api/signals/{seeded['s2'].id}")
    assert r.status_code == 200
    d = r.json()
    assert d["factors"] == {"authority": 1.0, "regional_relevance": 1.0, "novelty": 0.8, "consequence": 0.8,
                            "forward_lag": 0.6}
    assert d["story"]["distinct_sources"] == 2 and d["story"]["confidence"] == 0.75
    assert len(d["story"]["members"]) == 2
    assert d["topics"] == ["verstetigung"]
    assert d["entities"][0]["slug"] == "nachbarschaftslotsen"


async def test_events_keep_deadline_and_start_separate(client, seeded):
    await _login(client)
    r = await client.get("/api/events")
    evs = {e["name"]: e for e in r.json()["items"]}
    assert evs["SeLA call"]["deadline"] and evs["SeLA call"]["start_date"] is None
    assert evs["Haushalte 2027"]["signal_id"] is None
    assert evs["Council session"]["start_date"] and evs["Council session"]["deadline"] is None


async def test_sources_lists_not_collected_with_reason(client, seeded):
    await _login(client)
    r = await client.get("/api/sources")
    rows = {s["slug"]: s for s in r.json()["items"]}
    assert rows["sozialwerk-newsletter"]["collect"] is False
    assert "newsletter" in rows["sozialwerk-newsletter"]["not_collected_reason"]
    assert rows["lk-moosbach-presse"]["signals_7d"] == 1


async def test_trends_and_overview_and_meta(client, seeded):
    await _login(client)
    t = (await client.get("/api/trends", params={"weeks": 12})).json()
    assert t["movers"][0]["topic"] == "foerderung" and t["movers"][0]["delta"] == 2
    o = (await client.get("/api/overview")).json()
    assert o["latest_digest"]["lead_de"] == "Lead DE"
    assert o["top_stories"][0]["headline_de"] == "Neuer SeLA-Aufruf"
    assert [l["layer"] for l in o["layers"]] == list(vocab.LAYERS)
    m = (await client.get("/api/meta")).json()
    assert m["mode"] == "mock" and m["languages"] == ["de"]
    # German only: a label is {"de": …} and nothing else.
    for table in ("layers", "topics", "families", "signal_types"):
        assert m[table] and all(set(label) == {"de"} and label["de"] for label in m[table].values())
    assert m["layers"]["landkreis"] == {"de": "Landkreis & Dienste"}


def _english_keys(node) -> list[str]:
    if isinstance(node, dict):
        return [k for k in node if k == "en" or k.endswith("_en")] + [k for v in node.values() for k in _english_keys(v)]
    if isinstance(node, list):
        return [k for v in node for k in _english_keys(v)]
    return []


async def test_no_endpoint_serves_an_english_field(client, seeded):
    # German only. Wrong: an "en" label or a *_en field still travelling in any payload.
    await _login(client)
    story_id = (await client.get(f"/api/signals/{seeded['s2'].id}")).json()["story"]["id"]
    for path in ("/api/meta", "/api/overview", "/api/signals", f"/api/signals/{seeded['s1'].id}",
                 f"/api/signals/{seeded['s2'].id}", f"/api/stories/{story_id}", "/api/entities",
                 "/api/entities/nachbarschaftslotsen", "/api/events", "/api/digests", "/api/digests/latest",
                 "/api/trends", "/api/sources", "/api/cycles"):
        r = await client.get(path)
        assert r.status_code == 200, path
        assert _english_keys(r.json()) == [], path
    events = (await client.get("/api/events")).json()["items"]
    assert any(e.get("signal") and e["signal"]["headline_de"] for e in events)
    # The search reads the German text.
    assert (await client.get("/api/signals", params={"q": "sela-aufruf"})).json()["total"] == 1


async def test_entity_timeline(client, seeded):
    await _login(client)
    r = await client.get("/api/entities/nachbarschaftslotsen")
    assert r.status_code == 200
    assert r.json()["kind"] == "programme" and r.json()["timeline"][0]["headline_de"] == "Lotsen-Förderung beschlossen"
    lst = (await client.get("/api/entities", params={"kind": "programme"})).json()["items"]
    assert lst[0]["slug"] == "nachbarschaftslotsen" and lst[0]["count_90d"] == 1


async def test_digests_latest(client, seeded):
    await _login(client)
    r = await client.get("/api/digests/latest")
    assert r.status_code == 200
    body = r.json()
    assert body["sections"][0]["items"][0]["signal"]["headline_de"] == "Neuer SeLA-Aufruf"


async def test_run_cycle_button_says_running_while_another_process_holds_the_cycle(client, engine, monkeypatch):
    # Wrong: the button only knows its own process's task, so while the scheduler or the CLI
    # runs a cycle it says "Zyklus gestartet" and the started cycle silently does nothing.
    from sqlalchemy import text

    from scanner import cycle as cycle_mod

    started = []

    async def fake_cycle(factory):
        started.append(True)

    monkeypatch.setattr(cycle_mod, "run_cycle", fake_cycle)
    await _login(client)
    other = await (await engine.connect()).execution_options(isolation_level="AUTOCOMMIT")
    try:
        assert await other.scalar(text("SELECT pg_try_advisory_lock(:k)"), {"k": cycle_mod.CYCLE_LOCK})
        r = await client.post("/api/cycle/run")
        assert r.status_code == 200 and r.json()["started"] is False
    finally:
        await other.invalidate()
        await other.close()
    import asyncio
    await asyncio.sleep(0)
    assert started == []
    r = await client.post("/api/cycle/run")
    assert r.json()["started"] is True
    await asyncio.sleep(0)
    assert started == [True]
