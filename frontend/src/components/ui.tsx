import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { isNotFound } from "../api";
import { layerLabel, plainName, safeUrl, topicLabel } from "../domain";
import { fmtDate, fmtNum, pick, quoted, useT, type Key } from "../i18n";
import type { CitedSignal, Factors, Layer, Meta, Movement, QuestionLabels, Signal, WeekPoint } from "../types";

// ---------------------------------------------------------------------------------------------
// Score: one number and a bar; the five factors behind it as five bars
// ---------------------------------------------------------------------------------------------
export const FACTOR_ORDER: (keyof Factors)[] = ["authority", "regional_relevance", "novelty", "consequence", "forward_lag"];

function factorValue(f: Factors | null | undefined, k: keyof Factors): number {
  if (!f) return 0;
  const r = f as unknown as Record<string, number | undefined>;
  const v = r[k] ?? 0;
  return Math.max(0, Math.min(1, v));
}

function Bar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span aria-hidden className={`block relative h-[3px] bg-track ${className}`}>
      <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  );
}

/** "0,72" over a short bar: the score a signal is ranked by. */
export function ScoreMark({ score }: { score: number }) {
  const t = useT();
  return (
    <span className="block w-[60px] shrink-0" title={`${t("score")} ${fmtNum(score, 3)}`}>
      <span className="num block font-bold leading-[22px]">{fmtNum(score)}</span>
      <Bar value={score} className="mt-[5px]" />
    </span>
  );
}

/** Each factor named, with its value. */
export function FactorBars({ factors, score }: { factors: Factors; score: number }) {
  const t = useT();
  return (
    <div>
      <dl className="grid grid-cols-[auto_minmax(40px,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[13.5px] leading-[20px]">
        {FACTOR_ORDER.map((k) => {
          const v = factorValue(factors, k);
          return (
            <Fragment key={k}>
              <dt>{t(`f_${k}` as Key)}</dt>
              <dd className="m-0">
                <Bar value={v} />
              </dd>
              <dd className="m-0 num text-right">{fmtNum(v)}</dd>
            </Fragment>
          );
        })}
      </dl>
      <p className="num text-[13.5px] mt-2">
        <span className="mut">{t("score")}</span> <span className="font-bold">{fmtNum(score, 3)}</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Layers, topics, small marks
// ---------------------------------------------------------------------------------------------
export function LayerName({ layer, meta }: { layer: Layer | string | null | undefined; meta: Meta | null }) {
  if (!layer) return null;
  return <span>{layerLabel(layer, meta)}</span>;
}

export function TopicTag({ code, meta }: { code: string; meta: Meta | null }) {
  return (
    <Link to={`/signale?topic=${encodeURIComponent(code)}`} className="hit border border-rule px-1.5 text-[12px] leading-[20px]">
      {topicLabel(code, meta)}
    </Link>
  );
}

export function Corroboration({ s }: { s: Signal }) {
  const t = useT();
  if (!s.story || s.story.distinct_sources <= 1) return null;
  return (
    <span title={`${t("confidence")} ${fmtNum(s.story.confidence)}`}>
      {s.story.distinct_sources} {t("sources_n")}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// The questions: tilt between the two sides, balance over twelve weeks, movement
// ---------------------------------------------------------------------------------------------
/** Squash the running balance into (-1, 1): a balance of 3 already leans most of the way. */
const lean = (b: number) => Math.tanh(b / 3);

/**
 * A hairline with a tick at the middle; a heavy stroke runs from the tick to the square that
 * marks the balance. The side it leans to is named in bold underneath.
 */
export function TiltBar({ q, balance, movement, size = "s" }: { q: QuestionLabels; balance: number; movement: Movement; size?: "s" | "l" }) {
  const w = size === "l" ? 520 : 220;
  const h = 16;
  const cx = w / 2;
  const mx = cx + lean(balance) * (cx - 6);
  const quiet = movement === "quiet" && Math.abs(balance) < 0.05;
  const forL = pick(q, "for_label");
  const againstL = pick(q, "against_label");
  const toward = balance > 0.05 ? "for" : balance < -0.05 ? "against" : null;
  return (
    <div style={{ width: w }} className="max-w-full">
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={`${againstL}, ${forL}: ${fmtNum(balance, 1)}`} className="block">
        <line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" strokeWidth={1} />
        <line x1={cx} x2={cx} y1={0} y2={h} stroke="currentColor" strokeWidth={1} />
        {!quiet && <rect x={Math.min(cx, mx)} y={h / 2 - 2.5} width={Math.abs(mx - cx)} height={5} fill="currentColor" />}
        <rect x={mx - 4.5} y={h / 2 - 4.5} width={9} height={9} fill="var(--color-bg)" stroke="currentColor" strokeWidth={1.25} />
      </svg>
      <div className={`flex justify-between gap-4 mt-1.5 ${size === "l" ? "text-[13.5px] leading-[19px]" : "text-[12px] leading-[17px]"}`}>
        <span className={toward === "against" ? "font-bold" : "mut"}>{againstL}</span>
        <span className={`text-right ${toward === "for" ? "font-bold" : "mut"}`}>{forL}</span>
      </div>
    </div>
  );
}

export function MovementText({ q, movement, className = "" }: { q: QuestionLabels; movement: Movement; className?: string }) {
  const t = useT();
  if (movement === "for") return <span className={className}>{t("mv_toward", { label: pick(q, "for_label") })}</span>;
  if (movement === "against") return <span className={className}>{t("mv_toward", { label: pick(q, "against_label") })}</span>;
  if (movement === "mixed") return <span className={className}>{t("mv_mixed")}</span>;
  return <span className={`mut ${className}`}>{t("mv_quiet")}</span>;
}

/** Twelve weeks of running balance; up is "for", down is "against". */
export function BalanceSpark({ series, q, size = "s" }: { series: WeekPoint[]; q?: QuestionLabels; size?: "s" | "l" }) {
  const t = useT();
  const L = size === "l";
  const W = L ? 560 : 120;
  const H = L ? 150 : 30;
  const padL = L ? 6 : 1;
  // Large: a band at the top and bottom of the plot holds the two side labels; week numbers below.
  const top = L ? 18 : 1;
  const bottom = L ? H - 18 - 16 : H - 1;
  if (series.length === 0) return <svg width={W} height={H} aria-hidden />;
  const m = Math.max(1.5, ...series.map((p) => Math.abs(p.balance)));
  const step = (W - padL * 2) / Math.max(1, series.length - 1);
  const x = (i: number) => padL + i * step;
  const mid = (top + bottom) / 2;
  const y = (v: number) => mid - (v / m) * ((bottom - top) / 2 - 2);
  const pts = series.map((p, i) => `${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join(" ");
  const last = series[series.length - 1];
  const tip = (p: WeekPoint) => {
    const kw = `${t("week_short")} ${weekNo(p.week)}`;
    return `${kw}: ${p.balance >= 0 ? "+" : ""}${fmtNum(p.balance, 1)} (${p.n} ${t("q_evidence")})`;
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      {...(L ? { style: { width: "100%", height: "auto" } } : { width: W, height: H })}
      className="block max-w-full"
      role="img"
      aria-label={`${t("q_weeks")}: ${tip(last)}`}
    >
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--color-rule)" strokeDasharray="2 2" />
      {size === "l" && q && (
        <>
          <text x={0} y={11} fontSize={11} fill="var(--color-mut)">
            {pick(q, "for_label")}
          </text>
          <text x={0} y={bottom + 14} fontSize={11} fill="var(--color-mut)">
            {pick(q, "against_label")}
          </text>
          <line x1={0} x2={W} y1={H - 16} y2={H - 16} stroke="var(--color-ink)" />
          {series.map((p, i) =>
            i % 2 === series.length % 2 ? null : (
              <text key={p.week} x={x(i)} y={H - 3} textAnchor="middle" fontSize={10} fill="var(--color-mut)">
                {weekNo(p.week)}
              </text>
            ),
          )}
        </>
      )}
      <polyline points={pts} fill="none" stroke="var(--color-ink)" strokeWidth={size === "l" ? 2 : 1.5} strokeLinejoin="round" />
      {size === "l" &&
        series.map((p, i) => (p.n > 0 ? <rect key={p.week} x={x(i) - 3.5} y={y(p.balance) - 3.5} width={7} height={7} fill="var(--color-bg)" stroke="var(--color-ink)" strokeWidth={1.25} /> : null))}
      <rect x={x(series.length - 1) - (L ? 4 : 2.5)} y={y(last.balance) - (L ? 4 : 2.5)} width={L ? 8 : 5} height={L ? 8 : 5} fill="var(--color-ink)" />
      {series.map((p, i) => (
        <rect key={`h${p.week}`} x={x(i) - step / 2} y={0} width={step} height={H} fill="transparent">
          <title>{tip(p)}</title>
        </rect>
      ))}
    </svg>
  );
}

function weekNo(iso: string): number | string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
}

export function StrengthMark({ strength }: { strength: string }) {
  const t = useT();
  const key = (strength === "strong" ? "st_strong" : strength === "moderate" ? "st_moderate" : "st_weak") as Key;
  return <span>{t(key)}</span>;
}

// ---------------------------------------------------------------------------------------------
// Cited signals (the short shape embedded in questions, network and report payloads)
// ---------------------------------------------------------------------------------------------
export function CitedSignalLine({ s, meta = null }: { s: CitedSignal | null | undefined; meta?: Meta | null }) {
  if (!s) return null;
  const head = pick(s, "headline");
  return (
    <div className="min-w-0">
      {s.url ? (
        <a href={safeUrl(s.url)} target="_blank" rel="noreferrer" className="link">
          {head}
        </a>
      ) : (
        <span>{head}</span>
      )}
      <div className="meta mt-1">
        {s.source_name && <span>{plainName(s.source_name)}</span>}
        {s.layer && <span>{layerLabel(s.layer, meta)}</span>}
        <span>{fmtDate(s.published_at)}</span>
      </div>
    </div>
  );
}

export function Quote({ text, className = "" }: { text: string; className?: string }) {
  return <blockquote className={`m-0 ${className}`}>{quoted(text)}</blockquote>;
}

// ---------------------------------------------------------------------------------------------
// States and layout
// ---------------------------------------------------------------------------------------------
export function Empty({ k = "none_yet", children }: { k?: Key; children?: ReactNode }) {
  const t = useT();
  return <p className="mut py-5 max-w-[62ch]">{children ?? t(k)}</p>;
}

export function Loading() {
  const t = useT();
  return <p className="cap mut py-8">{t("loading")}</p>;
}

export function ErrorBox({ error, retry }: { error: Error; retry?: () => void }) {
  const t = useT();
  return (
    <div className="border border-ink p-4 my-4 max-w-[70ch]">
      <p>{t("error")}</p>
      <p className="mut text-[13.5px] mt-1">{error.message}</p>
      {retry && (
        <button type="button" className="btn btn-small mt-3" onClick={retry}>
          {t("retry")}
        </button>
      )}
    </div>
  );
}

/** A view whose endpoint does not exist yet (older backend) shows its empty state, not an error. */
export function Fail({ error, retry, emptyKey }: { error: Error; retry?: () => void; emptyKey?: Key }) {
  if (isNotFound(error) && emptyKey) return <Empty k={emptyKey} />;
  return <ErrorBox error={error} retry={retry} />;
}

/** A ruled block: a heavy line, a small capital heading, an optional note on the right. */
export function Section({ title, hint, right, children, id, className = "" }: { title?: ReactNode; hint?: ReactNode; right?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section className={`rule-strong pt-4 ${className}`} id={id}>
      {(title || right) && (
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 mb-3 min-h-[24px]">
          {title && <h2 className="cap">{title}</h2>}
          {right && <div className="text-[13.5px]">{right}</div>}
        </header>
      )}
      {hint && <p className="mut text-[14px] leading-[21px] max-w-[75ch] mb-3">{hint}</p>}
      {children}
    </section>
  );
}

export function CopyButton({ text }: { text: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  async function copy() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy");
      }
      setState("ok");
      window.setTimeout(() => setState("idle"), 2200);
    } catch {
      setState("fail");
    }
  }
  return (
    <span className="inline-flex items-center gap-3">
      {state === "fail" && <span className="mut text-[13px]">{t("copy_failed")}</span>}
      <button type="button" className={state === "ok" ? "btn btn-small btn-pri" : "btn btn-small"} onClick={() => void copy()} aria-live="polite">
        {state === "ok" ? t("copied") : t("copy")}
      </button>
    </span>
  );
}
