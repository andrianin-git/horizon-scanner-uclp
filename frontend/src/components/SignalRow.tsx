import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { layerLabel, plainName, relationLabel, safeUrl } from "../domain";
import { fmtDate, fmtNum, pick, useT } from "../i18n";
import type { Meta, Signal } from "../types";
import { qNumber, useQuestionsMap } from "../useQuestions";
import { Corroboration, FactorBars, LayerName, Quote, ScoreMark, StrengthMark, TopicTag } from "./ui";

/** Where an entity link goes: places filter the signal list, actors open in the network panel. */
export function entityHref(slug: string, kind: string): string {
  return kind === "place" ? `/signale?entity=${encodeURIComponent(slug)}` : `/netz?akteur=${encodeURIComponent(slug)}`;
}

/** One signal as a row; expands to its full reading: summary, score factors, questions, story. */
export function SignalRow({ s, meta, showLayer = true, compact = false }: { s: Signal; meta: Meta | null; showLayer?: boolean; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Signal | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      try {
        setDetail(await api.signal(s.id));
      } catch {
        setDetail(s);
      }
    }
  }

  const head = pick(s, "headline");
  const d = detail ?? s;
  const original = s.original_title && s.original_title.trim() !== head.trim() ? s.original_title : null;
  const type = meta?.signal_types?.[s.signal_type]?.de ?? s.signal_type;

  return (
    <article className="rule">
      <button type="button" onClick={() => void toggle()} className="hit w-full text-left flex gap-[18px] items-start py-3.5 pr-3" aria-expanded={open}>
        <ScoreMark score={s.score} />
        <span className="block min-w-0 flex-1">
          <span className={`block font-medium ${compact ? "text-[15.5px] leading-[22px]" : "text-[16.5px] leading-[23px]"}`}>{head}</span>
          {original && !compact && (
            <span className="block mut text-[13.5px] leading-[20px] mt-0.5" title={original}>
              {t("original")}: {original}
            </span>
          )}
          <span className="meta mt-1">
            {s.source_name && <span>{plainName(s.source_name)}</span>}
            {showLayer && <LayerName layer={s.layer} meta={meta} />}
            <span>{fmtDate(s.published_at)}</span>
            <Corroboration s={s} />
          </span>
        </span>
        {!compact && <span className="tag shrink-0 mt-0.5 max-sm:hidden">{type}</span>}
      </button>

      {open && (
        <div className="fade-in sheet !py-5 mb-4 ml-[78px] max-md:ml-0 grid gap-x-10 gap-y-6 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0">
            <p className="max-w-[68ch]">{pick(d, "summary")}</p>
            {d.topics.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {d.topics.map((c) => (
                  <TopicTag key={c} code={c} meta={meta} />
                ))}
              </div>
            )}
            {d.entities && d.entities.length > 0 && (
              <div className="mt-4">
                <h4 className="cap mut mb-1">{t("actors")}</h4>
                <p className="text-[14px]">
                  {d.entities.map((e, i) => (
                    <span key={e.slug}>
                      {i > 0 && ", "}
                      <Link to={entityHref(e.slug, e.kind)} className="link">
                        {e.name}
                      </Link>
                    </span>
                  ))}
                </p>
              </div>
            )}
            {d.places.length > 0 && (!d.entities || d.entities.length === 0) && <p className="mut mt-3 text-[14px]">{d.places.join(", ")}</p>}
            {d.judgements && d.judgements.length > 0 && <Judgements s={d} />}
            {d.edges && d.edges.length > 0 && (
              <div className="mt-4">
                <h4 className="cap mut mb-1">{t("relations_seen")}</h4>
                <ul className="text-[14px] space-y-1">
                  {d.edges.map((e) => (
                    <li key={e.id}>
                      <Link to={`/netz?akteur=${encodeURIComponent(e.a)}`} className="link">
                        {e.a}
                      </Link>{" "}
                      <span className="mut">{relationLabel(e.relation, meta)}</span>{" "}
                      <Link to={`/netz?akteur=${encodeURIComponent(e.b)}`} className="link">
                        {e.b}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {d.url && (
              <a href={safeUrl(d.url)} target="_blank" rel="noreferrer" className="btn btn-small mt-5">
                {t("open")}
              </a>
            )}
          </div>
          <aside className="min-w-0">
            <h4 className="cap mut mb-2">{t("factors")}</h4>
            <FactorBars factors={d.factors} score={d.score} />
            <p className="meta mt-3">
              <span>{type}</span>
            </p>
            {d.story && d.story.members && d.story.members.length > 1 && (
              <div className="mt-5">
                <h4 className="cap mut mb-1">{t("story_members")}</h4>
                <p className="mut text-[13.5px] mb-1">
                  {t("confidence")} {fmtNum(d.story.confidence)}
                </p>
                <ul className="text-[13.5px] leading-[20px] space-y-1.5">
                  {d.story.members.map((m) => (
                    <li key={m.id} className="grid grid-cols-[58px_minmax(0,1fr)] gap-2">
                      <span className="mut num">{fmtDate(m.published_at)}</span>
                      <span className="min-w-0">
                        {m.url ? (
                          <a href={safeUrl(m.url)} target="_blank" rel="noreferrer" className="link">
                            {plainName(m.source_name)}
                          </a>
                        ) : (
                          plainName(m.source_name)
                        )}
                        {m.is_founder && <span className="font-bold ml-1.5">{t("founder")}</span>}
                        {m.layer && <span className="mut block">{layerLabel(m.layer, meta)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      )}
    </article>
  );
}

function Judgements({ s }: { s: Signal }) {
  const t = useT();
  const qs = useQuestionsMap();
  return (
    <div className="mt-4">
      <h4 className="cap mut mb-1">{t("bears_on")}</h4>
      <ul>
        {s.judgements!.map((j) => {
          const q = qs[j.question_id];
          return (
            <li key={j.id} className="border-t border-rule py-2.5 first:border-t-0">
              <p className="text-[14px]">
                <Link to={`/fragen/${j.question_id}`} className="link font-medium">
                  {t("q_label", { n: qNumber(j.question_id) })}
                </Link>
                {q && <span className="ml-2">{pick(q, j.direction === "for" ? "for_label" : "against_label")}</span>}
                <span className="mut ml-2">
                  <StrengthMark strength={j.strength} />
                </span>
              </p>
              <Quote text={j.quote} className="mt-1" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
