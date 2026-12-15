import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, isNotFound, questionsCached } from "../api";
import { AgendaRow } from "../components/AgendaRow";
import { LayerFilter } from "../components/LayerFilter";
import { PageHeader } from "../components/PageHeader";
import { SignalRow } from "../components/SignalRow";
import { Empty, ErrorBox, Loading, Section, TiltBar } from "../components/ui";
import { layerLabel, layers } from "../domain";
import { agenda, eventRange, todayKey } from "../events";
import { fmtDate, parseDay, pick, useT, weekLabel } from "../i18n";
import { inPeriod, usePeriod } from "../period";
import type { Layer, Meta, Overview } from "../types";
import { useAsync } from "../useAsync";
import { usePeriodSignals } from "../usePeriodSignals";
import { balanceAt, evidenceIn, qNumber } from "../useQuestions";

const TOP = 6;
const DATES = 5;

export function Lage({ meta }: { meta: Meta | null }) {
  const t = useT();
  const { period } = usePeriod();
  const [layer, setLayer] = useState<Layer | "">("");
  const [notice, setNotice] = useState<string | null>(null);

  const ov = useAsync(() => api.overview(), []);
  const sig = usePeriodSignals(period);
  // The right-hand list is asked for per layer, so it is right even when the period holds more than one page.
  const list = useAsync(
    () => api.signals({ layer, since: period.from, until: period.to, sort: "score", per_page: TOP }),
    [layer, period.from, period.to],
  );
  const qs = useAsync(() => questionsCached(), []);
  const reports = useAsync(() => api.reports(), []);
  const ev = useAsync(() => {
    const r = eventRange(120);
    return api.events(r.from, r.to);
  }, []);

  async function runCycle() {
    try {
      const r = await api.runCycle();
      setNotice(r.started ? t("cycle_started") : t("cycle_running"));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  if (ov.error) return <Page><ErrorBox error={ov.error} retry={ov.reload} /></Page>;
  if (!ov.data) return <Page><Loading /></Page>;
  const o = ov.data;

  // The newest weekly report written inside the period supplies the lead; otherwise the strongest headlines do.
  const report = (reports.data ?? []).filter((r) => inPeriod(r.week ?? r.created_at, period)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const headlines = (sig.data?.top ?? []).slice(0, 3).map((s) => pick(s, "headline").replace(/[.;]+$/, ""));
  const lead = report ? pick(report, "lead") : headlines.length > 0 ? `${headlines.join("; ")}.` : "";

  const all = qs.data ?? [];
  const moved = all
    .map((q) => ({ q, n: evidenceIn(q, period) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || Math.abs(b.q.balance) - Math.abs(a.q.balance));
  const layersActive = sig.data ? layers().filter((l) => sig.data!.counts[l] > 0).length : 0;
  const upcoming = ev.data ? agenda(ev.data.items, todayKey()).slice(0, DATES) : [];

  return (
    <Page>
      <section className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="min-w-0 max-w-[62ch]">
          <p className="cap mut">{report ? t("lage_lead_report", { label: weekLabel(report.week ? parseDay(report.week) : new Date(report.created_at)).kw }) : t("lage_lead_top", { label: period.label })}</p>
          {sig.loading && !sig.data ? (
            <Loading />
          ) : lead ? (
            <p className="text-[24px] leading-[34px] font-light mt-2">{lead}</p>
          ) : (
            <Empty k="lage_none" />
          )}
          <p className="flex flex-wrap items-baseline gap-x-9 gap-y-1 mt-3">
            <Stat n={sig.data?.total ?? 0} label={sig.data?.total === 1 ? t("signal_1") : t("signals_n")} />
            <Stat n={moved.length} label={t("lage_stat_questions", { n: all.length })} />
            <Stat n={layersActive} label={t("lage_stat_layers", { n: layers().length })} />
          </p>
        </div>
        <Link to={report ? `/lagebericht/${report.id}` : "/lagebericht"} className="link font-bold">
          {t("read_report")}
        </Link>
      </section>

      <div className="flex flex-wrap gap-x-10 gap-y-9 mt-9">
        <Section
          className="flex-[999_1_460px] min-w-0"
          title={t("moving")}
          right={
            <Link to="/fragen" className="link">
              {t("all_questions")}
            </Link>
          }
        >
          {qs.loading && !qs.data ? (
            <Loading />
          ) : qs.error && !isNotFound(qs.error) ? (
            <ErrorBox error={qs.error} retry={qs.reload} />
          ) : moved.length === 0 ? (
            <Empty k={qs.error ? "q_none" : "moving_none"} />
          ) : (
            <ul>
              {moved.slice(0, 6).map(({ q, n }) => (
                <li key={q.id} className="rule">
                  <Link to={`/fragen/${q.id}`} className="hit grid sm:grid-cols-[34px_minmax(0,1fr)_220px] grid-cols-[34px_minmax(0,1fr)] gap-x-3 gap-y-3 py-3.5 pr-3">
                    <span className="num font-bold">{qNumber(q.id)}</span>
                    <span>
                      {pick(q, "title")} <span className="new ml-1">{t("n_new", { n })}</span>
                    </span>
                    <span className="max-sm:col-start-2">
                      <TiltBar q={q} balance={balanceAt(q, period)} movement={q.movement} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          className="flex-[1_1_320px] min-w-0"
          title={t("next_dates")}
          right={
            <Link to="/kalender" className="link">
              {t("nav_kalender")}
            </Link>
          }
        >
          {ev.error ? (
            <Empty k="no_events" />
          ) : !ev.data ? (
            <Loading />
          ) : upcoming.length === 0 ? (
            <Empty k="no_events" />
          ) : (
            <ul>
              {upcoming.map((en) => (
                <AgendaRow key={en.key} en={en} meta={meta} compact />
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section className="mt-9" title={t("lage_layers")} right={<span className="mut">{t("lage_layers_hint", { layer: layer ? layerLabel(layer, meta) : t("all_layers") })}</span>}>
        {sig.error && <ErrorBox error={sig.error} retry={sig.reload} />}
        <div className="flex flex-wrap gap-x-9 gap-y-6">
          <div className="flex-[1_1_240px] max-w-[320px] min-w-0">
            <LayerFilter value={layer} onChange={setLayer} counts={sig.data?.counts ?? {}} allCount={sig.data?.total ?? 0} meta={meta} />
          </div>
          <div className="flex-[999_1_480px] min-w-0">
            {list.error ? (
              <ErrorBox error={list.error} retry={list.reload} />
            ) : !list.data ? (
              <Loading />
            ) : list.data.items.length === 0 ? (
              <Empty k="lage_none" />
            ) : (
              <>
                {list.data.items.map((s) => (
                  <SignalRow key={s.id} s={s} meta={meta} showLayer={!layer} compact />
                ))}
                <p className="rule pt-3.5">
                  <Link to={layer ? `/signale?layer=${layer}&sort=score` : "/signale?sort=score"} className="link font-bold">
                    {t("lage_all_signals")}
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </Section>

      <CycleStrip o={o} notice={notice} onRun={() => void runCycle()} />
    </Page>
  );

}

function Page({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <div className="fade-in">
      <PageHeader title={t("nav_lage")} />
      {children}
    </div>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="num text-[26px] leading-[34px] font-light">{n}</span> {label}
    </span>
  );
}

/** What the last run of the scanner brought in, and the button that starts one. */
function CycleStrip({ o, notice, onRun }: { o: Overview; notice: string | null; onRun: () => void }) {
  const t = useT();
  const c = o.last_cycle;
  return (
    <Section className="mt-9" title={t("last_cycle")}>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        {c ? (
          <p className="meta !text-[14.5px] !text-ink">
            <span>{fmtDate(c.finished_at ?? c.started_at, { time: true })}</span>
            <span className="num">
              <b>{c.items_fetched}</b> {t("items_fetched")}
            </span>
            <span className="num">
              <b>{c.items_new}</b> {t("new_items")}
            </span>
            <span className="num">
              <b>{c.signals}</b> {t("signals_n")}
            </span>
            {typeof c.judgements === "number" && (
              <span className="num">
                <b>{c.judgements}</b> {t("judgements_n")}
              </span>
            )}
          </p>
        ) : (
          <p className="mut">{t("no_cycle")}</p>
        )}
        <span className="flex flex-wrap items-center gap-4">
          {notice && <span className="text-[13.5px]">{notice}</span>}
          <button type="button" className="btn btn-small" onClick={onRun}>
            {t("run_cycle")}
          </button>
        </span>
      </div>
    </Section>
  );
}
