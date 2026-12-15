import { useRef, useState } from "react";
import { api, errorDetail, HttpError } from "../api";
import { layerLabel, METHOD_LABELS, safeUrl } from "../domain";
import { daysUntil, fmtDate, pick, useT, type Key } from "../i18n";
import type { Meta, Suggestion } from "../types";
import { useAsync } from "../useAsync";
import { Empty, Fail, Loading, Section } from "./ui";

const HISTORY_STATUS_KEY: Record<string, Key> = {
  adopted: "src_status_adopted",
  declined: "src_status_declined",
  rejected: "src_status_rejected",
  failed: "src_status_failed",
};

/** A row-level failure: a translated headline, plus (for a failed re-verification) the backend's own reason, shown quieter. */
type RowError = { text: string; detail?: string };

/**
 * The weekly source-discovery run proposes new sources; a pending one is adopted automatically
 * after seven days unless declined. This panel shows what is open, lets staff act on it, and
 * keeps a collapsed record of what was already decided (Task 9's /api/suggestions).
 */
export function SuggestionsPanel({ meta, onShowSource }: { meta: Meta | null; onShowSource?: (slug: string) => void }) {
  const t = useT();
  const res = useAsync(() => api.suggestions("all"), []);
  const [running, setRunning] = useState(false);
  const [runNotice, setRunNotice] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [rowError, setRowError] = useState<Record<string, RowError | undefined>>({});
  // Checked and set synchronously (before the first state update lands) so a second click
  // on the same suggestion, fired before React re-renders the disabled button, is a no-op.
  const inFlight = useRef<Set<string>>(new Set());

  async function run() {
    setRunning(true);
    setRunNotice(null);
    try {
      const r = await api.runSuggestions();
      setRunNotice(t("src_run_result", { proposed: r.proposed, pending_new: r.pending_new, rejected: r.rejected, known: r.known }));
      res.reload();
    } catch (e) {
      setRunNotice(e instanceof HttpError && e.status === 409 ? t("src_run_busy") : errorDetail(e));
    } finally {
      setRunning(false);
    }
  }

  async function act(id: string, kind: "decline" | "adopt") {
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setBusy((b) => ({ ...b, [id]: true }));
    setRowError((r) => ({ ...r, [id]: undefined }));
    try {
      if (kind === "decline") await api.declineSuggestion(id);
      else await api.adoptSuggestion(id);
      res.reload();
    } catch (e) {
      // 409 always means someone else already resolved it (the router's own detail
      // string is not meant for display); 422 is a failed re-verification, with a reason worth
      // showing, quieter, after a translated headline.
      let err: RowError;
      if (e instanceof HttpError && e.status === 409) err = { text: t("src_conflict") };
      else if (e instanceof HttpError && e.status === 422) err = { text: t("src_reverify_failed"), detail: errorDetail(e) };
      else err = { text: errorDetail(e) };
      setRowError((r) => ({ ...r, [id]: err }));
    } finally {
      inFlight.current.delete(id);
      setBusy((b) => ({ ...b, [id]: false }));
    }
  }

  const runner = (
    <div className="flex flex-wrap items-center justify-end gap-4 max-w-full">
      {runNotice && <p className="mut max-w-[38ch]">{runNotice}</p>}
      <button type="button" className="btn btn-small" onClick={() => void run()} disabled={running}>
        {running ? t("src_run_running") : t("src_run_suggestions")}
      </button>
    </div>
  );

  if (res.error) {
    return (
      <Section className="mt-9" title={t("src_suggestions")} hint={t("src_suggestions_rule")} right={runner}>
        <Fail error={res.error} retry={res.reload} emptyKey="src_suggestions_none" />
      </Section>
    );
  }
  if (!res.data) {
    return (
      <Section className="mt-9" title={t("src_suggestions")} hint={t("src_suggestions_rule")}>
        <Loading />
      </Section>
    );
  }

  const pending = res.data
    .filter((s) => s.status === "pending")
    .sort((a, b) => (a.adopt_after ?? a.suggested_at).localeCompare(b.adopt_after ?? b.suggested_at));
  const history = res.data
    .filter((s) => s.status !== "pending")
    .sort((a, b) => (b.resolved_at ?? b.suggested_at).localeCompare(a.resolved_at ?? a.suggested_at));

  return (
    <Section className="mt-9" title={t("src_suggestions")} hint={t("src_suggestions_rule")} right={runner}>
      {pending.length === 0 ? (
        <Empty k="src_suggestions_none" />
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {pending.map((s) => (
            <SuggestionCard
              key={s.id}
              s={s}
              meta={meta}
              busy={!!busy[s.id]}
              error={rowError[s.id]}
              onDecline={() => void act(s.id, "decline")}
              onAdopt={() => void act(s.id, "adopt")}
            />
          ))}
        </ul>
      )}

      {history.length > 0 && (
        <div className="mt-5">
          <button type="button" className="btn btn-small" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
            {showHistory ? t("src_hide_history") : t("src_show_history")}
          </button>
          {showHistory && (
            <ul className="mt-3 max-w-[80ch]">
              {history.map((s) => (
                <HistoryRow key={s.id} s={s} onShowSource={onShowSource} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}

function SuggestionCard({
  s,
  meta,
  busy,
  error,
  onDecline,
  onAdopt,
}: {
  s: Suggestion;
  meta: Meta | null;
  busy: boolean;
  error: RowError | undefined;
  onDecline: () => void;
  onAdopt: () => void;
}) {
  const t = useT();
  const link = s.url ?? s.feed_url;
  const days = daysUntil(s.adopt_after);
  const adoptText =
    days === null ? null : days <= 0 ? t("src_adopt_today") : days === 1 ? t("src_adopt_in_1", { date: fmtDate(s.adopt_after, { weekday: true }) }) : t("src_adopt_in_n", { date: fmtDate(s.adopt_after, { weekday: true }), n: days });

  return (
    <li className="sheet !p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <h3 className="font-bold">
            {link ? (
              <a href={safeUrl(link)} target="_blank" rel="noreferrer" className="link">
                {s.name}
              </a>
            ) : (
              s.name
            )}
          </h3>
          <p className="meta mt-1">
            <span>{layerLabel(s.layer, meta)}</span>
            {s.places && s.places.length > 0 && <span>{s.places.join(", ")}</span>}
            {s.method && <span>{METHOD_LABELS[s.method] ?? s.method}</span>}
            {typeof s.items_at_check === "number" && (
              <span className="num">
                {s.items_at_check} {t("src_items_at_check")}
              </span>
            )}
          </p>
        </div>
        {adoptText && <p className="new">{adoptText}</p>}
      </div>

      <p className="mt-2.5 max-w-[70ch]">{pick(s, "rationale")}</p>

      {error && (
        <p className="text-[13.5px] leading-[20px] mt-2.5 max-w-[60ch]">
          <span className="font-bold">{error.text}</span>
          {error.detail && <span className="block">{error.detail}</span>}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button type="button" className="btn btn-small" onClick={onDecline} disabled={busy}>
          {t("src_decline")}
        </button>
        <button type="button" className="btn btn-small btn-pri" onClick={onAdopt} disabled={busy}>
          {t("src_adopt_now")}
        </button>
      </div>
    </li>
  );
}

function HistoryRow({ s, onShowSource }: { s: Suggestion; onShowSource?: (slug: string) => void }) {
  const t = useT();
  return (
    <li className="rule py-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5">
      <span className="min-w-0">
        {s.status === "adopted" && s.source_slug ? (
          <a
            href={`#src-${s.source_slug}`}
            className="link"
            onClick={(e) => {
              if (!onShowSource || !s.source_slug) return;
              e.preventDefault();
              onShowSource(s.source_slug);
            }}
          >
            {s.name}
          </a>
        ) : (
          s.name
        )}
      </span>
      <span className="mut num text-[13.5px] whitespace-nowrap">{fmtDate(s.resolved_at ?? s.suggested_at, { year: true })}</span>
      <span className="meta col-span-2">
        <span>{t(HISTORY_STATUS_KEY[s.status] ?? "src_status_rejected")}</span>
        {s.reason && <span>{s.reason}</span>}
      </span>
    </li>
  );
}
