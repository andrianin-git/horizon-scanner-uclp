import { useState, type ReactNode } from "react";
import { api } from "../api";
import { LayerFilter } from "../components/LayerFilter";
import { PageHeader } from "../components/PageHeader";
import { SuggestionsPanel } from "../components/SuggestionsPanel";
import { ErrorBox, Fail, Loading, Section } from "../components/ui";
import { corePlaces, layerLabel, layers, METHOD_LABELS, placeMatches, plainName, safeUrl } from "../domain";
import { fmtDate, useT } from "../i18n";
import type { Layer, Meta, SourceOut } from "../types";
import { useAsync } from "../useAsync";

export function Quellen({ meta }: { meta: Meta | null }) {
  const t = useT();
  const res = useAsync(() => api.sources(), []);
  const cycles = useAsync(() => api.cycles(), []);
  const [layer, setLayer] = useState<Layer | "">(layers()[0] ?? "");

  // A link from the suggestions history: show every layer, then bring the row into view.
  function showSource(slug: string) {
    setLayer("");
    window.setTimeout(() => document.getElementById(`src-${slug}`)?.scrollIntoView({ block: "center" }), 60);
  }

  const page = (children: ReactNode) => (
    <div className="fade-in">
      <PageHeader title={t("nav_quellen")} period={false} />
      {children}
    </div>
  );
  if (res.error) return page(<ErrorBox error={res.error} retry={res.reload} />);
  if (!res.data) return page(<Loading />);
  const items = res.data.items;
  const collected = items.filter((s) => s.collect).length;
  const models = meta ? [...new Set([meta.extraction_model, meta.judge_model, meta.digest_model].filter(Boolean))] : [];
  const ratio = (rows: SourceOut[]) => t("n_of", { a: rows.filter((r) => r.collect).length, b: rows.length });
  const LAYERS = layers();
  const byLayer = Object.fromEntries(LAYERS.map((l) => [l, items.filter((s) => s.layer === l)])) as Record<Layer, SourceOut[]>;
  const counts = Object.fromEntries(LAYERS.map((l) => [l, byLayer[l].length ? ratio(byLayer[l]) : 0]));
  const shown = (layer ? [layer] : LAYERS).filter((l) => byLayer[l].length > 0);

  return page(
    <>
      <p className="max-w-[75ch]">{t("src_lead")}</p>
      <p className="meta mt-1.5 mb-7">
        <span className="num">{t("src_of_collected", { a: collected, b: items.length })}</span>
        {models.length > 0 && (
          <span>
            {t("models")} {models.join(", ")}
          </span>
        )}
      </p>

      <div className="flex flex-wrap items-start gap-x-9 gap-y-6">
        <div className="flex-[1_1_240px] max-w-[320px] min-w-0">
          <LayerFilter value={layer} onChange={setLayer} counts={counts} allCount={ratio(items)} meta={meta} hint={t("src_collected")} />
        </div>
        <div className="sheet flex-[999_1_520px] min-w-0">
          {shown.map((l, i) => (
            <section key={l} className={i ? "mt-9" : ""}>
              <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-4">
                <h2 className="text-[22px] leading-[30px] font-light">{layerLabel(l, meta)}</h2>
                <p className="mut num text-[13.5px]">
                  {ratio(byLayer[l])} {t("src_collected")}
                </p>
              </header>
              <div className="overflow-x-auto">
                <table className="data min-w-[740px]">
                  <thead>
                    <tr>
                      <th>{t("source")}</th>
                      <th>{t("method")}</th>
                      <th>{t("authority")}</th>
                      <th>{t("status")}</th>
                      <th className="!text-right">{t("items_7d")}</th>
                      <th className="!text-right">{t("signals_7d")}</th>
                      <th>{t("last_ok")}</th>
                      <th>{t("reason")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byLayer[l].map((s) => (
                      <Row key={s.slug} s={s} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </div>

      <SuggestionsPanel meta={meta} onShowSource={showSource} />

      {corePlaces().length > 0 && <CorePlaceGrid items={items} />}

      <Section className="mt-9" title={t("cycles")}>
        {cycles.error ? (
          <Fail error={cycles.error} retry={cycles.reload} emptyKey="no_cycle" />
        ) : (
          <div className="overflow-x-auto">
            <table className="data min-w-[760px]">
              <thead>
                <tr>
                  <th>{t("last_cycle")}</th>
                  <th>{t("mode")}</th>
                  <th className="!text-right">{t("items_fetched")}</th>
                  <th className="!text-right">{t("new_items")}</th>
                  <th className="!text-right">{t("signals_n")}</th>
                  <th className="!text-right">{t("judgements_n")}</th>
                  <th>{t("result")}</th>
                </tr>
              </thead>
              <tbody>
                {cycles.data?.items.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap">{fmtDate(c.started_at, { time: true })}</td>
                    <td>{c.mode === "mock" ? t("mode_mock") : t("mode_live")}</td>
                    <td className="text-right num">{c.items_fetched}</td>
                    <td className="text-right num">{c.items_new}</td>
                    <td className="text-right num">{c.signals}</td>
                    <td className="text-right num">{c.judgements ?? ""}</td>
                    <td>{c.error ? <span className="font-bold">{c.error}</span> : c.finished_at ? t("cycle_ok") : t("running")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>,
  );
}

/** The core places: is each one covered by a verified source of its own, or only by search? */
function CorePlaceGrid({ items }: { items: SourceOut[] }) {
  const t = useT();
  const has30 = items.some((s) => typeof s.items_30d === "number");
  return (
    <Section className="mt-9" title={t("src_core_places")} hint={t("src_core_places_hint")}>
      <ul className="grid gap-x-6 gap-y-6 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        {corePlaces().map((m) => {
          const mine = items.filter((s) => (s.places ?? []).some((p) => placeMatches(p, m)));
          const coll = mine.filter((s) => s.collect);
          const direct = coll.some((s) => s.method !== "query");
          const status = direct ? "direct" : coll.length > 0 ? "query" : "none";
          const n = coll.reduce((acc, s) => acc + (has30 ? (s.items_30d ?? 0) : s.items_7d), 0);
          const methods = [...new Set(coll.map((s) => s.method))];
          return (
            <li key={m.slug} className={`pt-2.5 ${status === "direct" ? "rule-strong" : status === "query" ? "rule" : "border-t-[1.5px] border-dashed border-ink"}`}>
              <h3 className={`text-[17px] leading-[24px] font-medium ${status === "none" ? "mut" : ""}`}>{m.name}</h3>
              <p className={`text-[13px] leading-[19px] mt-0.5 ${status === "direct" ? "font-bold" : "mut"}`}>
                {status === "direct" ? t("src_direct") : status === "query" ? t("src_query_only") : t("src_none")}
              </p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 items-baseline text-[13.5px] leading-[20px]">
                <dt className="num font-bold text-right">{coll.length}</dt>
                <dd className="mut">{t("src_n_sources")}</dd>
                <dt className="num font-bold text-right">{n}</dt>
                <dd className="mut">{has30 ? t("src_items_30") : t("src_items_7")}</dd>
              </dl>
              {methods.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {methods.map((me) => (
                    <span key={me} className="tag !font-normal">
                      {METHOD_LABELS[me] ?? me}
                    </span>
                  ))}
                </p>
              )}
              {coll.length > 0 && (
                <ul className="mt-2 text-[13px] leading-[19px] space-y-0.5">
                  {coll.slice(0, 3).map((s) => (
                    <li key={s.slug} className="line-clamp-1" title={plainName(s.name)}>
                      {s.url || s.homepage ? (
                        <a href={safeUrl(s.url || s.homepage)} target="_blank" rel="noreferrer" className="link">
                          {plainName(s.name)}
                        </a>
                      ) : (
                        plainName(s.name)
                      )}
                    </li>
                  ))}
                  {coll.length > 3 && <li className="mut">{t("n_more", { n: coll.length - 3 })}</li>}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Row({ s }: { s: SourceOut }) {
  const t = useT();
  const link = s.url ?? s.homepage;
  return (
    <tr id={`src-${s.slug}`} className={s.collect ? "" : "mut"}>
      <td>
        {link ? (
          <a href={safeUrl(link)} target="_blank" rel="noreferrer" className="link">
            {plainName(s.name)}
          </a>
        ) : (
          plainName(s.name)
        )}
        {s.priority === "core" && <span className="tag ml-2">{t("core")}</span>}
        {s.origin === "suggestion" && <span className="tag ml-2">{t("src_suggestion_badge")}</span>}
      </td>
      <td>{METHOD_LABELS[s.method] ?? s.method}</td>
      <td>{s.authority}</td>
      <td>{s.collect ? s.status === "quarantined" ? <span className="font-bold">{t("quarantined")}</span> : t("active") : t("src_not_collected")}</td>
      <td className="text-right num">{s.collect ? s.items_7d : ""}</td>
      <td className="text-right num">{s.collect ? s.signals_7d : ""}</td>
      <td className="whitespace-nowrap">{s.collect ? fmtDate(s.last_ok_at, { time: true }) : ""}</td>
      <td className="text-[13.5px] leading-[20px] max-w-[280px]">{s.collect ? s.last_error : s.not_collected_reason}</td>
    </tr>
  );
}
