import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { dayKey, isoWeek, mondayOf, rangeText } from "./i18n";

/** The three grains the scanner can be read at. */
export type Gran = "w" | "m" | "q";
export const GRANS: Gran[] = ["w", "m", "q"];

export interface Period {
  gran: Gran;
  /** 0 is the running week, month or quarter; 1 the one before, and so on. */
  offset: number;
  /** First and last day, as "2026-12-07". */
  from: string;
  to: string;
  /** "KW 50", "Dezember 2026", "4. Quartal 2026" */
  label: string;
  /** "in Kalenderwoche 50", "im Dezember 2026", "im 4. Quartal 2026" */
  phrase: string;
  /** "7. bis 13. Dez. 2026" */
  range: string;
}

/** How far back each grain steps: a year of weeks, two years of months, three of quarters. */
const MAX_OFFSET: Record<Gran, number> = { w: 52, m: 24, q: 12 };

const LOCALE = "de-DE";

export function makePeriod(gran: Gran, offset: number, today: Date = new Date()): Period {
  let a: Date;
  let b: Date;
  let label: string;
  let phrase: string;
  if (gran === "w") {
    a = mondayOf(today);
    a.setDate(a.getDate() - 7 * offset);
    b = new Date(a);
    b.setDate(a.getDate() + 6);
    const { week } = isoWeek(a);
    label = `KW ${week}`;
    phrase = `in Kalenderwoche ${week}`;
  } else if (gran === "m") {
    a = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
    label = a.toLocaleDateString(LOCALE, { month: "long", year: "numeric" });
    phrase = `im ${label}`;
  } else {
    const q0 = Math.floor(today.getMonth() / 3);
    a = new Date(today.getFullYear(), (q0 - offset) * 3, 1);
    b = new Date(a.getFullYear(), a.getMonth() + 3, 0);
    label = `${Math.floor(a.getMonth() / 3) + 1}. Quartal ${a.getFullYear()}`;
    phrase = `im ${label}`;
  }
  return { gran, offset, from: dayKey(a), to: dayKey(b), label, phrase, range: rangeText(a, b) };
}

/** Is the day (an ISO date or timestamp) inside the period? */
export function inPeriod(iso: string | null | undefined, p: Period): boolean {
  if (!iso) return false;
  const d = iso.length > 10 ? dayKey(new Date(iso)) : iso;
  return d >= p.from && d <= p.to;
}

interface PeriodState {
  period: Period;
  setGran: (g: Gran) => void;
  /** +1 is one step into the past, -1 one step towards today. */
  step: (by: 1 | -1) => void;
  canOlder: boolean;
  canNewer: boolean;
}

const PeriodContext = createContext<PeriodState | null>(null);
const KEY = "scanner.period";

function readStored(): { gran: Gran; offset: number } {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (v && typeof v === "object") {
      const { gran, offset } = v as { gran?: unknown; offset?: unknown };
      if ((gran === "w" || gran === "m" || gran === "q") && typeof offset === "number" && offset >= 0 && offset <= MAX_OFFSET[gran])
        return { gran, offset: Math.floor(offset) };
    }
  } catch {
    /* storage unavailable or not JSON */
  }
  return { gran: "w", offset: 0 };
}

/** One period for the whole app: choosing a month on Lage keeps it on Signale. Kept for the browser tab. */
export function PeriodProvider({ children }: { children: ReactNode }) {
  const [sel, setSel] = useState(readStored);
  const value = useMemo<PeriodState>(() => {
    const store = (next: { gran: Gran; offset: number }) => {
      setSel(next);
      try {
        sessionStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    };
    return {
      period: makePeriod(sel.gran, sel.offset),
      setGran: (gran) => store({ gran, offset: 0 }),
      step: (by) => store({ gran: sel.gran, offset: Math.max(0, Math.min(MAX_OFFSET[sel.gran], sel.offset + by)) }),
      canOlder: sel.offset < MAX_OFFSET[sel.gran],
      canNewer: sel.offset > 0,
    };
  }, [sel]);
  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>;
}

export function usePeriod(): PeriodState {
  const v = useContext(PeriodContext);
  if (!v) throw new Error("usePeriod outside PeriodProvider");
  return v;
}
