import type { ReactNode } from "react";
import { api } from "../api";
import { AgendaRow } from "../components/AgendaRow";
import { PageHeader } from "../components/PageHeader";
import { Empty, ErrorBox, Loading, Section } from "../components/ui";
import { agenda, eventKind, eventName, eventRange, isFromReport, type AgendaEntry } from "../events";
import { dayKey, fmtDate, parseDay, useT } from "../i18n";
import { usePeriod, type Period } from "../period";
import type { EventOut, Meta } from "../types";
import { useAsync } from "../useAsync";

const LATER = 40;

export function Kalender({ meta }: { meta: Meta | null }) {
  const t = useT();
  const { period } = usePeriod();
  const res = useAsync(() => {
    const r = eventRange(400);
    return api.events(r.from, r.to);
  }, []);

  let body: ReactNode;
  if (res.error) body = <ErrorBox error={res.error} retry={res.reload} />;
  else if (!res.data) body = <Loading />;
  else {
    const items = res.data.items;
    const entries = agenda(items, period.from);
    const inside = entries.filter((en) => en.date <= period.to);
    const later = entries.filter((en) => en.date > period.to);
    // Windows that are open at some point from the start of the period on.
    const windows = items.filter((e) => eventKind(e) === "window" && e.start_date && e.end_date && e.end_date.slice(0, 10) >= period.from);
    body = (
      <>
        {(windows.length > 0 || entries.length > 0) && <Timeline windows={windows} entries={entries} period={period} />}

        <Section className="mt-9" title={t("cal_inside", { label: period.label })} right={<span className="mut num">{period.range}</span>}>
          {inside.length === 0 ? (
            <Empty k="no_events" />
          ) : (
            <ul>
              {inside.map((en, i) => (
                <AgendaRow key={en.key} en={en} meta={meta} first={i === 0} />
              ))}
            </ul>
          )}
        </Section>

        {later.length > 0 && (
          <Section className="mt-9" title={t("cal_later")}>
            <ul>
              {later.slice(0, LATER).map((en, i) => (
                <AgendaRow key={en.key} en={en} meta={meta} first={i === 0} />
              ))}
            </ul>
          </Section>
        )}
      </>
    );
  }

  return (
    <div className="fade-in">
      <PageHeader title={t("nav_kalender")} />
      <p className="max-w-[75ch] mb-7">{t("cal_lead")}</p>
      {body}
    </div>
  );
}

/**
 * Watch windows as bars on a month axis; deadlines and dates as marks on two rows above them.
 * The chosen period is the mint band, today the heavy line.
 */
function Timeline({ windows, entries, period }: { windows: EventOut[]; entries: AgendaEntry[]; period: Period }) {
  const t = useT();
  const now = new Date();
  const first = parseDay(period.from) < now ? parseDay(period.from) : now;
  const start = new Date(first.getFullYear(), first.getMonth(), 1);
  const lastEnd = Math.max(
    new Date(now.getFullYear(), now.getMonth() + 6, 1).getTime(),
    ...windows.map((w) => parseDay(w.end_date!).getTime()),
    ...entries.map((e) => parseDay(e.date).getTime()),
  );
  const endCap = new Date(start.getFullYear(), start.getMonth() + 18, 1).getTime();
  const lastDay = new Date(Math.min(lastEnd, endCap));
  const end = new Date(lastDay.getFullYear(), lastDay.getMonth() + 1, 1);
  const span = end.getTime() - start.getTime();
  const pct = (d: Date) => Math.max(0, Math.min(100, ((d.getTime() - start.getTime()) / span) * 100));
  const months: Date[] = [];
  for (let m = new Date(start); m < end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) months.push(m);
  const loc = "de-DE";
  const deadlines = entries.filter((e) => e.role === "deadline");
  const dates = entries.filter((e) => e.role === "event");
  const todayPct = pct(now);
  const pFrom = pct(parseDay(period.from));
  const pTo = pct(new Date(parseDay(period.to).getTime() + 86400000));

  const marks = (
    <>
      <span aria-hidden className="absolute inset-y-0 bg-sheet" style={{ left: `${pFrom}%`, width: `${Math.max(0.5, pTo - pFrom)}%` }} />
      <span aria-hidden className="absolute inset-y-0 w-0 border-l-2 border-ink" style={{ left: `${todayPct}%` }} />
    </>
  );
  const track = (children: ReactNode) => (
    <div className="relative h-8">
      {marks}
      {children}
    </div>
  );
  const span2 = (w: EventOut) => `${fmtDate(w.start_date, { year: true })} ${t("until")} ${fmtDate(w.end_date, { year: true })}`;

  return (
    <Section title={t("cal_windows")}>
      <div className="overflow-x-auto">
        <div className="min-w-[760px] grid grid-cols-[230px_minmax(0,1fr)] gap-x-4">
          <div />
          <div className="relative h-7 border-b-[1.5px] border-ink">
            {months.map((m) => (
              <span key={m.toISOString()} className="absolute top-0 h-full pl-1.5 border-l border-rule text-[12.5px] mut whitespace-nowrap" style={{ left: `${pct(m)}%` }}>
                {m.toLocaleDateString(loc, { month: "short" })}
                {m.getMonth() === 0 || m.getTime() === start.getTime() ? ` ${m.getFullYear()}` : ""}
              </span>
            ))}
          </div>

          <div className="flex items-center font-bold">{t("cal_deadlines_row")}</div>
          {track(
            deadlines.map((d) => (
              <span
                key={d.key}
                className="absolute top-1/2 w-[11px] h-[11px] bg-ink -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${pct(parseDay(d.date))}%` }}
                title={`${fmtDate(d.date, { year: true })}: ${eventName(d.e)}`}
              />
            )),
          )}

          <div className="flex items-center">{t("events_row")}</div>
          {track(
            dates.map((d) => (
              <span
                key={d.key}
                className="absolute top-1/2 w-[11px] h-[11px] bg-bg border-[1.5px] border-ink -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${pct(parseDay(d.date))}%` }}
                title={`${fmtDate(d.date, { year: true })}: ${eventName(d.e)}`}
              />
            )),
          )}

          {windows.map((w) => {
            const s = parseDay(w.start_date!);
            const e = parseDay(w.end_date!);
            const left = pct(s);
            const right = pct(e);
            const elapsed = Math.max(left, Math.min(right, todayPct));
            return (
              <div key={w.id} className="contents">
                <div className="rule py-2 leading-[20px]">
                  {eventName(w)}
                  <span className="block text-[12.5px] leading-[18px] mut">
                    {span2(w)}
                    {isFromReport(w) ? `, ${t("from_report")}` : ""}
                  </span>
                </div>
                <div className="rule relative" title={`${eventName(w)}: ${span2(w)}`}>
                  {marks}
                  <div className="absolute top-1/2 -translate-y-1/2 h-3.5 border-[1.5px] border-ink" style={{ left: `${left}%`, width: `${Math.max(0.6, right - left)}%` }} />
                  {elapsed > left && <div className="absolute top-1/2 -translate-y-1/2 h-3.5 bg-ink" style={{ left: `${left}%`, width: `${elapsed - left}%` }} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="meta mt-3">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="inline-block h-3.5 border-l-2 border-ink" />
          {t("cal_today")}, {fmtDate(dayKey(now), { year: true })}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="inline-block w-5 h-3.5 bg-sheet" />
          {period.label}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="inline-block w-[11px] h-[11px] bg-ink" />
          {t("deadline")}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="inline-block w-[11px] h-[11px] border-[1.5px] border-ink" />
          {t("event")}
        </span>
      </p>
    </Section>
  );
}
