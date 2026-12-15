import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import { LayerFilter } from "../components/LayerFilter";
import { PageHeader } from "../components/PageHeader";
import { SignalRow } from "../components/SignalRow";
import { Empty, ErrorBox, Loading, Section } from "../components/ui";
import { layerLabel, slugName, topicGroups, topicLabel } from "../domain";
import { useT } from "../i18n";
import { usePeriod } from "../period";
import type { Layer, Meta } from "../types";
import { useAsync } from "../useAsync";
import { usePeriodSignals } from "../usePeriodSignals";

export function Signale({ meta }: { meta: Meta | null }) {
  const t = useT();
  const { period } = usePeriod();
  const [sp, setSp] = useSearchParams();
  const layer = (sp.get("layer") ?? "") as Layer | "";
  const topic = sp.get("topic") ?? "";
  const type = sp.get("type") ?? "";
  const q = sp.get("q") ?? "";
  const minScore = sp.get("min_score") ?? "";
  const sort = sp.get("sort") ?? "published";
  const page = Number(sp.get("page") ?? "1");
  const entity = sp.get("entity") ?? "";

  const counts = usePeriodSignals(period);
  const res = useAsync(
    () => api.signals({ layer, topic, type, q, min_score: minScore, sort, page, per_page: 50, entity, since: period.from, until: period.to }),
    [layer, topic, type, q, minScore, sort, page, entity, period.from, period.to],
  );

  function set(k: string, v: string) {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setSp(next);
  }

  const pages = res.data ? Math.max(1, Math.ceil(res.data.total / res.data.per_page)) : 1;
  const groups = topicGroups(meta);
  // A topic in the URL that meta does not list (older or newer vocabulary) still shows as selected.
  const topicKnown = !topic || groups.some((g) => g.codes.includes(topic));
  const field = "flex flex-col gap-[3px]";

  return (
    <div className="fade-in">
      <PageHeader title={t("nav_signale")} />
      <div className="flex flex-wrap gap-x-9 gap-y-6">
        <div className="flex-[1_1_240px] max-w-[320px] min-w-0">
          <LayerFilter value={layer} onChange={(l) => set("layer", l)} counts={counts.data?.counts ?? {}} allCount={counts.data?.total ?? 0} meta={meta} />
        </div>

        <Section className="flex-[999_1_520px] min-w-0" title={layer ? layerLabel(layer, meta) : t("all_layers")}>
          <p className="-mt-2 mb-4">{res.data ? t("sig_count", { count: res.data.total === 1 ? t("n_signals_1") : t("n_signals", { n: res.data.total }), phrase: period.phrase }) : " "}</p>

          <div className="flex flex-wrap items-end gap-3 pb-4">
            <label className={field}>
              <span className="cap mut">{t("type")}</span>
              <select value={type} onChange={(e) => set("type", e.target.value)} className="min-w-[170px]">
                <option value="">{t("all_types")}</option>
                {Object.entries(meta?.signal_types ?? {}).map(([code, lbl]) => (
                  <option key={code} value={code}>
                    {lbl.de}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              <span className="cap mut">{t("topics")}</span>
              <select value={topic} onChange={(e) => set("topic", e.target.value)} className="max-w-[230px]">
                <option value="">{t("all_topics")}</option>
                {!topicKnown && <option value={topic}>{topic}</option>}
                {groups.map((g) =>
                  g.family ? (
                    <optgroup key={g.family} label={g.label}>
                      {g.codes.map((code) => (
                        <option key={code} value={code}>
                          {topicLabel(code, meta)}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    g.codes.map((code) => (
                      <option key={code} value={code}>
                        {topicLabel(code, meta)}
                      </option>
                    ))
                  ),
                )}
              </select>
            </label>
            <label className={field}>
              <span className="cap mut">{t("min_score")}</span>
              <select value={minScore} onChange={(e) => set("min_score", e.target.value)}>
                <option value="">{t("all")}</option>
                {["0.05", "0.1", "0.2", "0.3", "0.5"].map((v) => (
                  <option key={v} value={v}>
                    {t("min_score_from", { v: v.replace(".", ",") })}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${field} flex-1 min-w-[190px]`}>
              <span className="cap mut">{t("search_label")}</span>
              <input
                key={q}
                type="search"
                placeholder={t("search")}
                defaultValue={q}
                onKeyDown={(e) => e.key === "Enter" && set("q", (e.target as HTMLInputElement).value)}
                onBlur={(e) => e.target.value !== q && set("q", e.target.value)}
              />
            </label>
            <div className="seg" role="group" aria-label={t("sort")}>
              <button type="button" aria-pressed={sort === "published"} onClick={() => set("sort", "published")}>
                {t("sort_published")}
              </button>
              <button type="button" aria-pressed={sort === "score"} onClick={() => set("sort", "score")}>
                {t("sort_score")}
              </button>
            </div>
          </div>
          {entity && (
            <p className="pb-4">
              <button type="button" className="hit inline-flex items-center gap-2 min-h-[34px] px-3 bg-mark text-navy text-[14px]" onClick={() => set("entity", "")}>
                <span>
                  <span className="font-bold">{t("entity_filter")}</span> {slugName(entity)}
                </span>
                <span className="cap">{t("remove")}</span>
              </button>
            </p>
          )}

          {res.error && <ErrorBox error={res.error} retry={res.reload} />}
          {res.loading && !res.data && <Loading />}
          {res.data && (
            <>
              {res.data.items.length === 0 ? (
                <div className="rule">
                  <Empty k="sig_none" />
                </div>
              ) : (
                res.data.items.map((s) => <SignalRow key={s.id} s={s} meta={meta} showLayer={!layer} />)
              )}
              {pages > 1 && (
                <div className="rule flex items-center gap-4 pt-4">
                  <button type="button" className="btn btn-small" disabled={page <= 1} onClick={() => set("page", String(page - 1))}>
                    {t("prev")}
                  </button>
                  <span className="num text-[13.5px]">{t("page_of", { a: page, b: pages })}</span>
                  <button type="button" className="btn btn-small" disabled={page >= pages} onClick={() => set("page", String(page + 1))}>
                    {t("next")}
                  </button>
                </div>
              )}
            </>
          )}
        </Section>
      </div>
    </div>
  );
}
