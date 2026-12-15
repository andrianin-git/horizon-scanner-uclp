import { plainName } from "./domain";
import { dayKey, parseDay } from "./i18n";
import type { EventKind, EventOut } from "./types";

/** Kind, inferred for rows from an older backend that does not send it. */
export function eventKind(e: EventOut): EventKind {
  if (e.kind) return e.kind;
  return e.deadline && !e.start_date ? "deadline" : "event";
}

export function eventName(e: EventOut): string {
  return plainName(e.name);
}

export function eventNote(e: EventOut): string {
  return e.note_de ?? "";
}

/** The date a row is filed under: the deadline, else its start. */
export function eventDate(e: EventOut): string | null {
  return eventKind(e) === "deadline" ? (e.deadline ?? e.start_date) : (e.start_date ?? e.deadline);
}

/** The last day the row is still relevant. */
export function eventEnd(e: EventOut): string | null {
  return e.end_date ?? e.deadline ?? e.start_date;
}

export function isFromReport(e: EventOut): boolean {
  return e.origin === "report" || (!e.signal_id && !!e.slug);
}

export const todayKey = () => dayKey(new Date());

/** Rows that are not over yet, i.e. whose end is today or later. */
export function upcoming(items: EventOut[]): EventOut[] {
  const today = todayKey();
  return items.filter((e) => {
    const end = eventEnd(e);
    return !!end && end.slice(0, 10) >= today;
  });
}

/** Share of a window already elapsed, 0..1. */
export function windowProgress(e: EventOut): number {
  if (!e.start_date || !e.end_date) return 0;
  const s = parseDay(e.start_date).getTime();
  const en = parseDay(e.end_date).getTime();
  const now = Date.now();
  if (en <= s) return 1;
  return Math.max(0, Math.min(1, (now - s) / (en - s)));
}

/** A from/to pair wide enough to catch windows that opened up to a year ago. */
export function eventRange(daysAhead: number): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now);
  from.setDate(now.getDate() - 365);
  const to = new Date(now);
  to.setDate(now.getDate() + daysAhead);
  return { from: dayKey(from), to: dayKey(to) };
}

/** One dated line of the calendar: a deadline, a date, or the start or end of a window. */
export type AgendaEntry = { key: string; date: string; role: "deadline" | "event" | "start" | "end"; e: EventOut };

const ROLE_ORDER = { deadline: 0, end: 1, start: 2, event: 3 } as const;

/**
 * Everything that happens on a day from `from` on, in date order. Windows contribute their start
 * and their end; an event with a separate registration deadline contributes both.
 */
export function agenda(items: EventOut[], from: string): AgendaEntry[] {
  const out: AgendaEntry[] = [];
  const add = (key: string, date: string | null | undefined, role: AgendaEntry["role"], e: EventOut) => {
    const d = date?.slice(0, 10);
    if (d && d >= from) out.push({ key, date: d, role, e });
  };
  for (const e of items) {
    const k = eventKind(e);
    if (k === "deadline") add(`${e.id}-d`, e.deadline ?? e.start_date, "deadline", e);
    else if (k === "window") {
      add(`${e.id}-s`, e.start_date, "start", e);
      add(`${e.id}-e`, e.end_date, "end", e);
    } else {
      add(`${e.id}-v`, e.start_date ?? e.deadline, "event", e);
      if (e.deadline && e.start_date && e.deadline !== e.start_date) add(`${e.id}-dl`, e.deadline, "deadline", e);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}
