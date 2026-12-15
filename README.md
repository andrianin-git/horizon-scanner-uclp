# Horizon Scanner

A horizon scanner you configure for your own field. It reads a catalogue of public sources
every day, keeps what counts as a real development, checks each one against the questions
you want to track over months, and writes a weekly report in which every claim links back to
the source that made it.

The repository is a skeleton. It ships with no subject of its own: what your scanner watches,
for whom, and how it sorts what it finds all live in six small files under `data/`.

> **Kurz auf Deutsch.** Ein Horizont-Scanner zum Selbstaufsetzen. Er liest täglich die
> Quellen, die du ihm gibst (Feeds, Listenseiten, Nachrichtensuchen, einzelne Seiten, PDFs),
> hält fest, was sich wirklich bewegt, liest jede Meldung gegen deine Beobachtungsfragen und
> schreibt einmal pro Woche einen Lagebericht. Jede Aussage ist mit der Quelle belegt.
> Oberfläche und Berichte sind deutsch. Was der Scanner beobachtet, steht in `data/`, nicht
> im Code.

It was built by Nicklas Berild Lundblad in the first edition of the TUM Think Tank Strategic
Foresight Clinic and has been cut loose from that project so that others can run their own.

## What it does

```mermaid
flowchart LR
    A[source catalogue<br/>verified live] --> B[collect<br/>rss · page · query · diff · pdf]
    B --> C[extract<br/>one structured call per item]
    C --> D[stories & score<br/>embeddings, corroboration]
    D --> E[judge<br/>your monitoring questions]
    E --> F[network<br/>who funds, commissions, coordinates whom]
    D --> H[weekly report<br/>+ a note to forward]
    E --> H
    S[weekly source scout<br/>web search] -->|adopted after 7 days<br/>unless declined| A
```

**Collect.** Five ways of reading a source: RSS and Atom feeds; list pages such as
"Aktuelles" or "Pressemitteilungen"; news searches; a single page whose changes are the news
(the diff is the item); and the text of PDFs linked from a page, which is where agendas,
minutes and budgets usually sit. Only sources that answered a live check are collected. The
rest stay in the catalogue with the reason.

**Extract.** One model call per new item decides whether it carries a signal, meaning a
specific, checkable development. If it does, the model writes a German headline and summary
and tags topics, places, organisations, bodies, programmes, offices, events and deadlines.
Persons are never stored; offices are.

**Stories and score.** The same development reported by four outlets counts once, with three
corroborations. Each story gets a score: authority × relevance × novelty × consequence ×
how far ahead of the decision it sits. All five factors are shown, never just the product.

**Monitoring questions.** You write the questions ("Is project X becoming permanent before
its grant ends?"). Each relevant signal is read as evidence for or against a question, with
a strength and a verbatim quote. A weekly balance per question fades toward zero when no new
evidence comes in.

**Network and calendar.** Relations between actors are added only when a source states them,
and the quote is kept. Deadlines and meetings found in the sources go on a calendar next to
the dates you seeded yourself.

**Weekly report.** A lead, the movement per question, sections per source layer, links across
layers, a watch list, and a short note in plain prose that is written to be forwarded.

**Source scout.** Once a week a web-searching model proposes new sources for the gaps in your
coverage. Each proposal is fetched and verified. It joins the catalogue after seven days
unless someone declines it, and a decline is permanent.

The interface has seven views, in German: Lage, Fragen, Netz, Lagebericht, Signale, Kalender
and Quellen.

## Who could use this

The scanner pays off when a small team has to follow a field that moves slowly, across more
sources than anyone has time to read. Some ways to set it up:

**A welfare organisation or NGO** that depends on public decisions it does not make.
- Sources: council and committee pages of the municipalities it works in, the funding pages
  of two ministries, the news pages of the other providers in the region.
- Questions: "Will the neighbourhood-help project get a permanent budget line before the
  grant ends in 2027?" · "Are providers in the region cutting opening hours for lack of
  staff?"

**A municipal or regional administration**, for instance a planning or climate office.
- Sources: state and federal funding portals, the official gazette, the press pages of
  comparable towns, the regional paper.
- Questions: "Which towns our size have moved heat planning from concept to a council
  decision?" · "Is a funding programme we rely on being closed or re-tendered?"

**A foundation or funder** that wants to see a field before it commits money.
- Sources: grantee news pages, other funders' calls, evaluations and data releases from
  research institutes.
- Questions: "Who else funds youth mental health in our three regions, and is anyone
  pulling out?" · "Do pilot projects we funded show up in regular budgets two years later?"

**A company or an industry association** watching regulation and its market.
- Sources: the consultation pages of the regulator, standards bodies, trade press, the
  newsrooms of five competitors, public tender portals.
- Questions: "Is the packaging rule moving from draft to a dated obligation?" · "Are
  competitors announcing capacity in the product line we plan to enter?"

**A research group or a foresight course** that needs a shared evidence base for one topic.
- Sources: institute and preprint feeds, ministry strategy pages, parliamentary papers,
  specialist media.
- Questions: "Is hydrogen for heating gaining or losing political support in the Länder?"
  · "Which of our four scenario drivers had new evidence this month?"

**A local newsroom or a citizens' initiative** that wants leads from documents few people open.
- Sources: council information systems, agenda and minutes PDFs, budget pages, the planning
  notices of the district.
- Questions: "Is the swimming pool closure back on an agenda?" · "Which items were moved to
  non-public sessions?"

What these have in common: public sources, a field that can be named, and questions that
stay the same for months. The scanner is a poor fit for breaking news, for social media
monitoring (it does not read social platforms), and for sources behind a login.

## What you need

- Docker, for the database (PostgreSQL 16 with the pgvector extension)
- Python 3.12 and Node 22
- An Anthropic API key, once you want real output. Without one, everything runs in mock
  mode on keyword rules, at no cost.

## Setting it up

Do the steps in this order. Each one leaves you with something that runs.

### 1. Start the empty scanner

```bash
git clone <your copy of this repository> horizon-scanner && cd horizon-scanner
docker compose up -d                         # Postgres with pgvector on port 5441

cd backend
python3.12 -m venv .venv && .venv/bin/pip install -e ".[test]"
cp .env.example .env
.venv/bin/alembic upgrade head               # create the schema

cd ../frontend && npm install && npm run build    # builds into backend/static
cd ../backend && .venv/bin/uvicorn scanner.main:app --port 8471
```

Open http://localhost:8471 and sign in with the password from `backend/.env`
(`change-me` until you change it). You see seven empty views and the placeholder layers from
`data/profile.yaml`. That is the skeleton working.

To work on the interface itself, run `npm run dev` in `frontend/` instead of building: the
dev server on port 3001 passes `/api` through to the backend.

### 2. Describe your scanner

Open `data/profile.yaml`. Every field is commented in the file. The ones that matter most:

| Field | What to write |
|---|---|
| `scanner.name`, `region`, `subtitle` | What the interface and the sign-in page show |
| `scanner.subject` | The field and area, as in "a horizon scanner for *…*" |
| `scanner.focus` | What relevance and consequence are scored against |
| `scanner.readers`, `guiding_question`, `change` | Who reads it, the one question it serves, what counts as change |
| `layers` | The groups your sources fall into. The report is organised by them |
| `scopes` | The level a source speaks for (local, regional, national …) |
| `topics` | Your topic vocabulary, grouped into families. The extractor may use nothing else |
| `prompt.*` | Optional. Examples of signals and non-signals, scoring anchors, rules for the judge |

The texts under `scanner` and `prompt` are pasted into the model prompts, so write them as
you would brief a careful analyst. Time spent on `prompt.signals` and `prompt.not_signals`
is the cheapest way to cut noise.

Layer, scope and topic codes end up in the database. Rename a label whenever you like;
change a code only before you have collected anything. Restart the backend after editing the
profile, because it is read once at start.

### 3. Add sources

`data/sources.yaml` is the catalogue, and the file explains its fields. One entry looks like
this:

```yaml
- slug: beispiel-presse
  name: Beispiel e.V. — Pressemitteilungen
  layer: verbaende
  authority: high
  scope: regional
  method: rss
  url: https://www.example.org/presse/feed.xml
  priority: core
```

Then verify and load:

```bash
cd backend
.venv/bin/python scripts/check_sources.py    # fetches every source, writes data/sources-live.json
.venv/bin/python scripts/load_sources.py     # loads everything in data/ into the database
```

`check_sources.py` prints one line per source: what it found, or why it found nothing. A
source that fails stays in the catalogue and is shown in the Quellen view as not collected.
Start with ten to twenty sources you already read by hand. Add the long tail later; the
weekly scout will also suggest some.

On choosing a method: use `rss` wherever a feed exists. Use `page` for news lists without
one, `pdf` for pages that link agendas, minutes or budgets, `diff` for a single page whose
wording matters (an organisation chart, a funding guideline), and `query` for a news search
when a place or topic has no source of its own.

### 4. Add what you already know (optional)

- `data/entities.yaml`: places, organisations, bodies, programmes and offices the scanner
  should recognise from the first day. Places are a closed list. Mark the units you want
  covered one by one (municipalities, sites, member organisations) with `core: true`; the
  Quellen view then shows coverage per place and the scout looks there first.
- `data/questions.yaml`: your monitoring questions, each with a description of what counts
  as evidence for and against. Four good questions beat fifteen vague ones.
- `data/network.yaml`: relations between actors that you can already source.
- `data/calendar.yaml`: known meetings, deadlines and watch windows.

Run `scripts/load_sources.py` again after every change. It is idempotent.

### 5. Run a cycle in mock mode

```bash
.venv/bin/python scripts/run_cycle.py             # collect, extract, score, judge
.venv/bin/python scripts/run_cycle.py --report    # write the weekly report
```

Without an API key the extractor works on the `keywords` of your topics and the judge on the
optional `mock:` rules of your questions. The output is crude and marked `[mock]`. It is
there to show that your sources deliver items and that the pipeline runs end to end before
you spend anything.

### 6. Go live

Put `ANTHROPIC_API_KEY` into `backend/.env` and check that your key can reach the configured
models:

```bash
.venv/bin/python scripts/check_models.py
```

Then run a cycle again. The first live cycle is the expensive one, because every item of the
last 60 days is new. Cost follows volume: one small-model call per new item, a mid-size model
that judges signals in batches of ten, and one large-model call per week for the report.
`MAX_EXTRACTIONS_PER_CYCLE` (default 600) caps a cycle; set it to 50 for the first run and
read the result before you raise it. Model names are settings in `backend/scanner/config.py`.

With the app running, the scheduler takes over: a cycle every day at 05:00 UTC, the report on
Thursdays at 18:00 and the source scout on Mondays at 06:00 (both Europe/Berlin). All three
can also be started from the interface.

### 7. Put it online

The reference setup is one container plus a Postgres database.
[docs/deploy-railway.md](docs/deploy-railway.md) walks through it on Railway. Any host that
runs a Dockerfile and offers PostgreSQL with pgvector works the same way.

Before the scanner is reachable from outside, set `ENVIRONMENT=production`, an
`APP_PASSWORD` of at least 12 characters and a random `SECRET_KEY` of at least 32. The app
refuses to start in production without them, because the interface has buttons that spend
money on your API key. Sign-in is one shared password; after eight wrong attempts an address
is locked out for 15 minutes.

## Settings

Environment variables, read from `backend/.env` locally:

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | local compose database | A plain `postgresql://…` URL is accepted too |
| `ANTHROPIC_API_KEY` | unset | Unset means mock mode |
| `APP_PASSWORD`, `SECRET_KEY` | development values | Must be replaced in production |
| `ENVIRONMENT` | `development` | `production` enforces the two above and secure cookies |
| `SCHEDULER_ENABLED` | `true` | Set to `false` to run cycles only by hand |
| `CYCLE_HOUR_UTC` | `5` | Hour of the daily cycle |
| `REPORT_WEEKDAY`, `REPORT_HOUR_LOCAL`, `REPORT_TIMEZONE` | `thu`, `18`, `Europe/Berlin` | When the weekly report is written |
| `MAX_EXTRACTIONS_PER_CYCLE` | `600` | Upper bound on extraction calls per cycle |
| `USER_AGENT` | generic | Name yourself to the sites you read |
| `DATA_DIR` | `data/` | Where the profile and the catalogue live |

Everything else (models, thresholds, limits for PDFs and pages) is in
`backend/scanner/config.py`, each with a comment, and can be set the same way.

## What keeps it honest

People act on what the scanner says, so nothing a model writes is taken on trust:

- A judgement is stored only if its quote is a verbatim passage, at least three words long,
  from one field of that signal's source text.
- A network edge that comes from a signal must carry the signal and the quote. The database
  enforces it.
- The weekly report may cite only the signals, events and judgements it was given. A
  validator rejects anything else, and every number in the weekly note must appear in the
  input.
- No signal is dated in the future. Undated list-page items whose own text gives a date
  older than 60 days are treated as archive.
- URLs proposed by the source scout are fetched behind a guard that refuses private and
  internal addresses.

## Tests

```bash
cd backend && .venv/bin/python -m pytest -q     # needs the compose database
cd frontend && npm run build && npx oxlint
```

The suite always runs in mock mode, so it never costs money, and it builds its own database
(`scanner_test`). It runs against a made-up scanner in `backend/tests/fixtures/world`, a
fictional county and its social services. That world exists for the tests only; start your
own scanner from `data/`.

## Layout

```
data/               your scanner: profile, sources, entities, questions, network, calendar
backend/scanner/    collect · extract · analyse · questions · network · report · suggest · api
backend/scripts/    check_sources · load_sources · run_cycle · check_models · start.sh
backend/tests/      pytest suite and its fixture world
frontend/src/       the seven views
docs/               deployment guide
```

## Limits

- The interface and everything the models write are German. The strings are in
  `frontend/src/i18n.ts`; the output language is fixed in the prompts under
  `backend/scanner/`. Translating both is possible and has not been done.
- Models are called through the Anthropic API only.
- Signal types, relation types, entity kinds and actor kinds are fixed in
  `backend/scanner/vocab.py`. Layers, scopes and topics are yours.
- One process and one shared password. This is a tool for a team, with no user accounts.
- Sites that render their content with JavaScript only, or that block automated reading,
  cannot be collected. `check_sources.py` tells you which ones.
- The scanner fetches each source once a day. Check a site's terms before you add it.

## Licence and credit

MIT, see [LICENSE](LICENSE). Built by Nicklas Berild Lundblad for the TUM Think Tank
Strategic Foresight Clinic. The mark in the sidebar is the Foresight Clinic's; if you run a
scanner of your own, put your own into `frontend/src/components/Logo.tsx`.
