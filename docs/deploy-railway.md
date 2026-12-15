# Deploying on Railway

This puts the scanner on [Railway](https://railway.com) as two services: the app, built from
the `Dockerfile`, and a PostgreSQL database. Plan for about half an hour.

The steps follow Railway's documentation as it stood in December 2026. They have not been
run end to end with this repository, and Railway renames things in its dashboard from time
to time, so treat the labels as a guide and the variables as the part that must be exact.

## Before you start

- Your scanner runs locally and `data/` holds your profile and sources (README, steps 1–5).
- `data/sources-live.json` is committed. The container does not check sources itself: it
  loads what you verified on your machine.
- The repository is on GitHub, in an account or organisation Railway may read.
- You are on a Railway plan that keeps services running. On the Free plan services are
  serverless and go to sleep, which stops the scanner's built-in scheduler.

## 1. Create the project

In Railway, create a new project and choose your GitHub repository as its source. Railway
finds the `Dockerfile` in the repository root and builds from it; nothing else needs to be
configured for the build. The image contains the built interface, the backend, your `data/`
directory and the embedding model, so the first build takes a few minutes.

The first deployment will fail, because there is no database yet. That is expected.

## 2. Add the database

On the project canvas, click **+ New** and add a **PostgreSQL** database. Railway's Postgres
image includes the pgvector extension, which the scanner needs for story matching; the first
migration enables it with `CREATE EXTENSION IF NOT EXISTS vector`, so there is nothing to do
by hand.

The database is private to the project by default. Leave it that way.

## 3. Set the variables

Open the app service, go to its variables and add:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (use the name your database service has on the canvas) |
| `ENVIRONMENT` | `production` |
| `APP_PASSWORD` | a password of at least 12 characters |
| `SECRET_KEY` | a random string of at least 32 characters, e.g. from `openssl rand -hex 32` |
| `ANTHROPIC_API_KEY` | your key. Leave it out to run in mock mode first |
| `USER_AGENT` | optional: a string that names you to the sites you read |

`${{Postgres.DATABASE_URL}}` is a reference variable: Railway fills in the database's own
connection string and keeps it current. The scanner accepts the plain `postgresql://` form
Railway provides.

With `ENVIRONMENT=production` the app refuses to start if `APP_PASSWORD` or `SECRET_KEY` are
missing or too short. If a deployment crashes at once, look for "refusing to start in
production" in its log.

## 4. Health check

In the app service's settings, set the health check path to `/api/health`. Railway then
waits for the new container to answer before it switches traffic to it. The default timeout
of 300 seconds is enough: at start the container applies database migrations, loads `data/`
and only then starts serving.

Set the restart policy to restart on failure.

## 5. Give it an address

In the app service: **Settings → Networking → Public Networking → Generate Domain**. The
app listens on the `PORT` Railway injects, so no port needs to be entered.

Open the address, sign in with `APP_PASSWORD`, and check the Quellen view: your sources
should be listed, with the ones that passed the live check marked as collected.

## 6. Keep it awake

The scheduler runs inside the app process. It starts the daily cycle, the weekly report and
the weekly source scout. It can only do that while the service is running, so make sure
Serverless (formerly "App Sleeping") is switched off for the app service, and run a single
replica.

## 7. The first cycle

Either wait for the next scheduled run (05:00 UTC by default) or press **Zyklus jetzt
starten** in the Lage view. With an API key set, the first cycle reads up to 60 days of
backlog. To keep that first bill small, set `MAX_EXTRACTIONS_PER_CYCLE=50` for the first
day and remove it afterwards.

## Changing the scanner later

Your `data/` directory is part of the image. To change sources, questions or the profile:

1. Edit the files locally.
2. Run `scripts/check_sources.py` if you touched `sources.yaml`.
3. Commit and push.

Railway rebuilds and redeploys, and the start script loads the new data. Loading is
idempotent: sources that left the catalogue are removed only if they never collected
anything, and nothing already collected is lost.

Sources the weekly scout adopted live in the database only. They are not written back to
`sources.yaml`.

## If something goes wrong

- **Deployment fails the health check.** Read the deploy log from the top. A profile that
  does not validate stops the app with a message that names the field.
- **`extension "vector" is not available`.** The database is not Railway's standard Postgres
  image. Use that one, or any Postgres image that ships pgvector, such as
  `pgvector/pgvector:pg16` with a volume for its data directory.
- **No cycle ran overnight.** Check that the service did not sleep (step 6) and that
  `SCHEDULER_ENABLED` is not set to `false`.
- **The interface shows "Testbetrieb".** No `ANTHROPIC_API_KEY` is set on the app service.

## Other hosts

Nothing in the app is specific to Railway. It needs a host that builds the `Dockerfile`,
passes a `PORT`, and provides a PostgreSQL 16 database with pgvector through `DATABASE_URL`.
For a single machine, `docker compose` with the database from `docker-compose.yml` and the
app image next to it is enough.
