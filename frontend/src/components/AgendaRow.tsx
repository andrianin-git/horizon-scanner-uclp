import { slugName, safeUrl, topicLabel } from "../domain";
import { eventName, eventNote, isFromReport, type AgendaEntry } from "../events";
import { fmtDate, pick, useT } from "../i18n";
import type { Meta } from "../types";

export function useRoleLabel() {
  const t = useT();
  return (role: AgendaEntry["role"]) =>
    role === "deadline" ? t("deadline") : role === "event" ? t("event") : role === "start" ? t("window_start") : t("window_end");
}

/** One dated line: the day, what kind of date it is, and what it is about. `compact` is the rail on Lage. */
export function AgendaRow({ en, meta, compact = false, first = false }: { en: AgendaEntry; meta: Meta | null; compact?: boolean; first?: boolean }) {
  const t = useT();
  const roleLabel = useRoleLabel();
  const e = en.e;
  const fromReport = isFromReport(e);
  const where = [slugName(e.place), e.programme ? `${t("programme")} ${slugName(e.programme)}` : null, compact ? null : e.location, compact ? null : e.organizer].filter(Boolean);
  const date = <span className="num font-bold whitespace-nowrap">{fmtDate(en.date, { year: true })}</span>;
  const name = <span className={`block ${en.role === "deadline" ? "font-bold" : ""}`}>{eventName(e)}</span>;
  const source = <span>{fromReport ? t("from_report") : t("from_signal")}</span>;

  if (compact)
    return (
      <li className={`${first ? "" : "rule"} grid grid-cols-[96px_minmax(0,1fr)] gap-x-3.5 py-3`}>
        {date}
        <span className="min-w-0">
          {name}
          <span className="meta mt-1">
            <span>{roleLabel(en.role)}</span>
            {where.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
            {source}
          </span>
        </span>
      </li>
    );

  const note = eventNote(e);
  return (
    <li className={`${first ? "" : "rule"} grid grid-cols-[96px_minmax(0,1fr)] md:grid-cols-[96px_150px_minmax(0,1fr)] gap-x-3.5 gap-y-1 py-3.5`}>
      {date}
      <span className="max-md:col-start-2">
        <span className="tag">{roleLabel(en.role)}</span>
      </span>
      <div className="min-w-0 max-md:col-start-2">
        {name}
        {note && <p className="text-[14px] leading-[21px] mt-0.5 max-w-[75ch]">{note}</p>}
        <div className="meta mt-1">
          {where.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
          {e.topic && <span>{topicLabel(e.topic, meta)}</span>}
          {en.role === "start" && e.end_date && (
            <span>
              {t("until")} {fmtDate(e.end_date, { year: true })}
            </span>
          )}
          <span>
            {fromReport ? t("from_report") : t("from_signal")}
            {fromReport && e.brief_ref && /^\d+$/.test(e.brief_ref) ? `, ${t("footnote")} ${e.brief_ref}` : ""}
          </span>
        </div>
        {!fromReport && e.signal && (
          <p className="text-[13.5px] leading-[20px] mt-1">
            {e.signal.url ? (
              <a href={safeUrl(e.signal.url)} target="_blank" rel="noreferrer" className="link">
                {pick(e.signal, "headline")}
              </a>
            ) : (
              pick(e.signal, "headline")
            )}
          </p>
        )}
        {e.registration_url && (
          <p className="text-[13.5px] mt-1">
            <a href={safeUrl(e.registration_url)} target="_blank" rel="noreferrer" className="link">
              {t("register")}
            </a>
          </p>
        )}
      </div>
    </li>
  );
}
