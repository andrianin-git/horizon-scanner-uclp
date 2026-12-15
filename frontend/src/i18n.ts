const STRINGS = {
  // shell
  // The scanner's own name, region and subtitle come from its profile (/api/branding).
  app_name: "Horizont-Scanner",
  nav_label: "Ansichten",
  nav_lage: "Lage",
  nav_fragen: "Fragen",
  nav_netz: "Netz",
  nav_bericht: "Lagebericht",
  nav_signale: "Signale",
  nav_kalender: "Kalender",
  nav_quellen: "Quellen",
  theme_dark: "Dunkel",
  mode_mock: "Testbetrieb",
  mode_live: "Live",
  mode_mock_hint: "Kein API-Schlüssel gesetzt: Auswertung, Fragen und Lagebericht sind regelbasierte Platzhalter, keine Analyse.",
  password: "Passwort",
  sign_in: "Anmelden",
  wrong_password: "Das Passwort stimmt nicht.",
  loading: "Lädt",
  error: "Diese Ansicht konnte nicht geladen werden.",
  retry: "Erneut versuchen",
  none_yet: "Noch nichts gesammelt. Ein Zyklus sammelt und wertet die Quellen aus.",
  week_short: "KW",
  last_cycle: "Letzter Zyklus",
  from_report: "aus den Stammdaten",
  from_signal: "aus einem Signal",
  footnote: "Fn.",
  open: "Quelle öffnen",
  all: "Alle",
  yes: "ja",
  no: "nein",
  remove: "entfernen",
  n_of: "{a} von {b}",
  n_new: "{n} neu",
  n_more: "und {n} weitere",
  n_signals: "{n} Signale",
  n_signals_1: "1 Signal",
  n_evidence_1: "1 Beleg",
  signal_1: "Signal",

  // period
  period: "Zeitraum",
  period_older: "Früherer Zeitraum",
  period_newer: "Späterer Zeitraum",
  gran_w: "Woche",
  gran_m: "Monat",
  gran_q: "Quartal",

  // score
  score: "Score",
  factors: "Score-Faktoren",
  f_authority: "Autorität",
  f_regional_relevance: "Regionalbezug",
  f_novelty: "Neuheit",
  f_consequence: "Tragweite",
  f_forward_lag: "Vorlauf",

  // signal row
  sources_n: "Quellen",
  confidence: "Konfidenz",
  original: "Originaltitel",
  topics: "Themen",
  actors: "Akteure",
  story_members: "Berichtet von",
  founder: "zuerst",
  bears_on: "Belegt für die Fragen",
  relations_seen: "Beziehungen in dieser Meldung",
  q_label: "Frage {n}",

  // Lage
  lage_lead_report: "Kern des Lageberichts, {label}",
  lage_lead_top: "Stärkste Signale, {label}",
  lage_none: "Keine Signale in diesem Zeitraum.",
  lage_stat_questions: "von {n} Fragen mit neuen Belegen",
  lage_stat_layers: "von {n} Ebenen mit Signalen",
  lage_layers: "Signale nach Ebene",
  lage_layers_hint: "{layer}, höchster Score zuerst",
  lage_all_signals: "Alle Signale anzeigen",
  moving: "Fragen mit neuen Belegen",
  moving_none: "Keine Frage hat in diesem Zeitraum neue Belege bekommen.",
  all_questions: "Alle Fragen",
  next_dates: "Fristen und Termine",
  read_report: "Lagebericht lesen",
  run_cycle: "Zyklus jetzt starten",
  cycle_started: "Zyklus gestartet. Das dauert einige Minuten; danach neu laden.",
  cycle_running: "Ein Zyklus läuft bereits.",
  cycle_ok: "ok",
  items_fetched: "Einträge geholt",
  new_items: "neu",
  signals_n: "Signale",
  judgements_n: "Bewertungen",
  no_cycle: "Noch kein Zyklus gelaufen.",

  // movement
  mv_toward: "Tendenz: {label}",
  mv_mixed: "gemischt",
  mv_quiet: "ruhig",
  st_weak: "schwach",
  st_moderate: "mittel",
  st_strong: "stark",

  // Fragen
  q_with_new: "Mit neuen Belegen",
  q_without_new: "Ohne neue Belege",
  q_weeks: "12 Wochen",
  q_evidence: "Belege",
  q_evidence_n: "{n} Belege",
  q_of: "Frage {n} von {total}",
  q_counts_for: "Als „{label}“ zählt",
  q_where: "Wo das sichtbar wird",
  q_driver: "Treiber",
  q_no_evidence: "Noch keine Belege.",
  q_balance_hint: "Wöchentliche Bilanz der Belege; ohne neue Belege klingt sie ab.",
  q_none: "Die Fragen sind noch nicht geladen. Sobald der Bewerter gelaufen ist, erscheinen sie hier.",
  q_movement_4w: "Bewegung, 4 Wochen",
  new_mark: "neu",
  new_mark_means: "Beleg aus dem gewählten Zeitraum",

  // Netz
  net_lead: "Belegte Beziehungen zwischen Akteuren. Durchgezogene Linien stammen aus den Stammdaten, Strich-Punkt-Linien aus einer Meldung. Gestrichelt mit Fragezeichen: eine Verbindung, die fehlt.",
  net_edge_report: "Beziehung aus den Stammdaten",
  net_edge_signal: "Beziehung aus einer Meldung",
  net_edge_missing: "Fehlende Verbindung (nicht öffentlich belegt)",
  net_missing: "fehlt",
  net_pick: "Einen Akteur im Netz anklicken, um seine Verbindungen und Meldungen zu sehen.",
  net_links: "Verbindungen",
  net_no_links: "Keine belegten Verbindungen.",
  net_timeline: "Meldungen",
  net_no_timeline: "Noch keine Meldungen zu diesem Akteur.",
  net_all_items: "Alle {n} Meldungen anzeigen",
  net_gaps_of: "Offene Fragen",
  net_forums: "Gremien",
  net_forum: "Gremium",
  net_convener: "Einberufen von",
  net_attendance: "Teilnahme sichtbar",
  net_minutes: "Öffentliche Protokolle",
  net_treatment: "Umgang im Scanner",
  net_gaps: "Lücken",
  net_gaps_lead: "Was sich nicht öffentlich belegen ließ. Das sind Fragen für Gespräche, keine Fakten zum Nachtragen.",
  net_close: "Auswahl aufheben",
  net_empty: "Das Netz ist noch leer. Es wird beim Laden der Stammdaten angelegt.",
  net_discovered: "entdeckt",
  net_seeded: "aus den Stammdaten",
  net_n_items: "{n} Meldungen in 30 Tagen",
  gap_missing_edge: "Fehlende Verbindung",
  gap_not_found: "Nicht gefunden",
  gap_interview: "Für Gespräche",

  // Lagebericht
  rep_in_period: "Berichte im Zeitraum",
  rep_none_period: "Kein Lagebericht in diesem Zeitraum.",
  rep_latest: "Zum neuesten Lagebericht, {range}",
  rep_for_week: "Lagebericht für die Woche vom {range}",
  rep_core: "Kern",
  rep_by_layer: "Nach Ebene",
  rep_none: "Noch kein Lagebericht. Er entsteht einmal pro Woche aus den Signalen der Woche, oder jetzt per Knopfdruck.",
  rep_run: "Lagebericht jetzt erstellen",
  rep_running: "Wird erstellt, das kann eine Minute dauern.",
  rep_no_signals: "Kein Bericht erstellt: in den letzten 7 Tagen gab es keine neuen Signale.",
  rep_written_by: "verfasst von",
  rep_questions: "Fragen der Woche",
  rep_chains: "Ketten über Ebenen",
  rep_chains_hint: "Wo eine Entwicklung die nächste speist.",
  rep_watch: "Im Blick behalten",
  weekly_note: "Wochennotiz",
  weekly_note_basis: "Worauf die Notiz beruht",
  copy: "Kopieren",
  copied: "Kopiert",
  copy_failed: "Kopieren nicht möglich; Text markieren und kopieren.",

  // Signale
  layer: "Ebene",
  all_layers: "Alle Ebenen",
  type: "Art",
  all_types: "Alle Arten",
  all_topics: "Alle Themen",
  search: "Überschriften durchsuchen",
  search_label: "Suche",
  min_score: "Mindest-Score",
  min_score_from: "ab {v}",
  sig_count: "{count} {phrase}",
  sig_none: "Keine Signale für diese Auswahl.",
  page_of: "Seite {a} von {b}",
  prev: "Zurück",
  next: "Weiter",
  sort: "Sortierung",
  sort_published: "neueste",
  sort_score: "höchster Score",
  entity_filter: "Akteur",

  // Kalender
  cal_lead: "Fristen, Termine und Zeitfenster. Was aus den Stammdaten stammt, ist markiert; der Rest kommt aus Meldungen.",
  cal_windows: "Zeitfenster",
  cal_inside: "Im Zeitraum, {label}",
  cal_later: "Danach",
  cal_today: "heute",
  cal_deadlines_row: "Fristen",
  events_row: "Termine",
  deadline: "Frist",
  event: "Termin",
  window_start: "Zeitfenster beginnt",
  window_end: "Zeitfenster endet",
  running: "läuft",
  until: "bis",
  programme: "Programm",
  register: "Anmeldung",
  no_events: "Keine datierten Termine oder Fristen in diesem Zeitraum.",

  // Quellen
  src_lead: "Jede katalogisierte Quelle, ob sie gesammelt wird und was sie lieferte.",
  src_collected: "gesammelt",
  src_not_collected: "nicht gesammelt",
  src_of_collected: "{a} von {b} Quellen werden gesammelt",
  src_core_places: "Abdeckung der Kernorte",
  src_core_places_hint: "Je Ort: gesammelte Quellen, Einträge der letzten 30 Tage, Methoden.",
  src_n_sources: "Quellen",
  src_items_30: "Einträge in 30 Tagen",
  src_items_7: "Einträge in 7 Tagen",
  src_direct: "direkte Quelle geprüft",
  src_query_only: "nur Suchabfrage",
  src_none: "keine gesammelte Quelle",
  method: "Methode",
  authority: "Autorität",
  status: "Status",
  items_7d: "Einträge 7 T",
  signals_7d: "Signale 7 T",
  last_ok: "Zuletzt OK",
  reason: "Grund",
  core: "Kern",
  quarantined: "in Quarantäne",
  active: "aktiv",
  models: "Modelle",
  cycles: "Letzte Zyklen",
  source: "Quelle",
  mode: "Modus",
  result: "Ergebnis",

  // Vorschläge (self-updating sources)
  src_suggestions: "Vorschläge",
  src_suggestions_rule: "Neue Quellen schlägt der Scanner wöchentlich vor. Wer nicht ablehnt, stimmt zu: nach sieben Tagen wird die Quelle nach erneuter Prüfung aufgenommen.",
  src_suggestions_none: "Derzeit keine offenen Vorschläge.",
  src_suggestion_badge: "Vorschlag",
  src_decline: "Ablehnen",
  src_adopt_now: "Jetzt aufnehmen",
  src_adopt_today: "wird heute aufgenommen",
  src_adopt_in_1: "wird am {date} aufgenommen (1 Tag)",
  src_adopt_in_n: "wird am {date} aufgenommen ({n} Tage)",
  src_items_at_check: "Einträge bei Prüfung",
  src_run_suggestions: "Neue Vorschläge suchen",
  src_run_running: "läuft",
  src_run_busy: "Es läuft bereits ein Lauf.",
  src_run_result: "{proposed} geprüft, {pending_new} neu, {rejected} abgelehnt, {known} bekannt",
  src_conflict: "Der Vorschlag wurde inzwischen bearbeitet. Bitte neu laden.",
  src_reverify_failed: "Erneute Prüfung fehlgeschlagen",
  src_show_history: "Verlauf anzeigen",
  src_hide_history: "Verlauf ausblenden",
  src_status_adopted: "aufgenommen",
  src_status_declined: "abgelehnt",
  src_status_rejected: "verworfen",
  src_status_failed: "fehlgeschlagen",
} as const;

export type Key = keyof typeof STRINGS;

/** t("key") or t("key", {n: 3}) — `{n}` placeholders are filled from vars. */
export function useT() {
  return (key: Key, vars?: Record<string, string | number>) => {
    let s: string = STRINGS[key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

/** Pick `${base}_de`. */
export function pick(obj: object | null | undefined, base: string): string {
  if (!obj) return "";
  const v = (obj as Record<string, unknown>)[`${base}_de`];
  return typeof v === "string" ? v : "";
}

const LOCALE = "de-DE";

/** Parse "2026-10-14" as a local calendar date (not UTC midnight). */
export function parseDay(iso: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(iso);
}

export function fmtDate(iso: string | null | undefined, opts: { time?: boolean; year?: boolean; weekday?: boolean } = {}): string {
  if (!iso) return "";
  const d = parseDay(iso);
  if (Number.isNaN(d.getTime())) return iso;
  // The year is shown when asked for, or when it is not the current one.
  const year = opts.year ?? d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(LOCALE, {
    ...(opts.weekday ? { weekday: "short" } : {}),
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
    ...(opts.time ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

/** "Donnerstag, 10. Dezember 2026" */
export function fmtLongDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = parseDay(iso.length > 10 ? dayKey(new Date(iso)) : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Days from today's calendar date to `iso`'s (both local); negative when it is in the past. */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const d = parseDay(iso);
  if (Number.isNaN(d.getTime())) return null;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86400000);
}

export function fmtNum(v: number, digits = 2): string {
  return v.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

/** ISO 8601 week number. */
export function isoWeek(d: Date): { year: number; week: number } {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7) };
}

/** "7. bis 13. Dez. 2026", "30. Nov. bis 6. Dez. 2026", "29. Dez. 2026 bis 4. Jan. 2027"; never a dash. */
export function rangeText(a: Date, b: Date, month: "short" | "long" = "short"): string {
  const full = (d: Date) => d.toLocaleDateString(LOCALE, { day: "numeric", month, year: "numeric" });
  if (a.getFullYear() !== b.getFullYear()) return `${full(a)} bis ${full(b)}`;
  if (a.getMonth() !== b.getMonth()) return `${a.toLocaleDateString(LOCALE, { day: "numeric", month })} bis ${full(b)}`;
  return `${a.getDate()}. bis ${full(b)}`;
}

/** "KW 42" and "12. bis 18. Oktober 2026" for the week containing `d`. */
export function weekLabel(d: Date): { kw: string; range: string } {
  const mon = mondayOf(d);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return { kw: `KW ${isoWeek(mon).week}`, range: rangeText(mon, sun, "long") };
}

/** German quotation marks. */
export function quoted(s: string): string {
  return `„${s}“`;
}
