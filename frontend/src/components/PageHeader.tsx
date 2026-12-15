import type { ReactNode } from "react";
import { useT } from "../i18n";
import { GRANS, usePeriod } from "../period";

const GRAN_KEY = { w: "gran_w", m: "gran_m", q: "gran_q" } as const;

function Arrow({ left = false }: { left?: boolean }) {
  return (
    <svg aria-hidden width="22" height="12" viewBox="0 0 22 12" className={left ? "rotate-180" : ""}>
      <path d="M0 6h20M15 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Week, month or quarter, and a step back and forth through them. One choice for every view. */
export function PeriodControl() {
  const t = useT();
  const { period, setGran, step, canOlder, canNewer } = usePeriod();
  return (
    <div role="group" aria-label={t("period")} className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
      <div className="seg">
        {GRANS.map((g) => (
          <button key={g} type="button" aria-pressed={period.gran === g} onClick={() => setGran(g)}>
            {t(GRAN_KEY[g])}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-0.5">
        <button type="button" className="hit icon-btn" aria-label={t("period_older")} title={t("period_older")} onClick={() => step(1)} disabled={!canOlder}>
          <Arrow left />
        </button>
        <span className="num min-w-[168px] text-center text-[13.5px] font-bold whitespace-nowrap">{period.range}</span>
        <button type="button" className="hit icon-btn" aria-label={t("period_newer")} title={t("period_newer")} onClick={() => step(-1)} disabled={!canNewer}>
          <Arrow />
        </button>
      </div>
    </div>
  );
}

/**
 * Every page opens the same way: its name, the period it is read for (where the page depends
 * on one), and the Think Tank line: a short heavy stroke over a hairline.
 */
export function PageHeader({ title, period = true, children }: { title: string; period?: boolean; children?: ReactNode }) {
  const { period: p } = usePeriod();
  return (
    <header className="flex flex-col gap-5 mb-[26px]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h1 className="text-[34px] leading-[42px] font-light">
          {title}
          {period ? ` ${p.phrase}` : ""}
        </h1>
        {period ? <PeriodControl /> : children}
      </div>
      <div aria-hidden className="relative h-[3px]">
        <span className="absolute inset-x-0 top-px h-px bg-current" />
        <span className="absolute left-0 top-0 w-1/3 h-[3px] bg-current" />
      </div>
    </header>
  );
}
