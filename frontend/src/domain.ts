// Labels and lookups for the scanner's vocabulary. Layers, topic families, core places and
// entity names belong to the scanner's profile and arrive with /api/meta; App hands the
// answer to `setVocabulary` once, before any view renders. The engine's own vocabularies
// (relations, actor kinds, methods) are labelled here.
import type { ActorKind, CorePlace, Layer, Meta } from "./types";

let current: Meta | null = null;

/** Called once by App when /api/meta has answered. */
export function setVocabulary(meta: Meta | null): void {
  current = meta;
}

/** The profile's layer codes, in profile order. */
export function layers(): Layer[] {
  return current ? Object.keys(current.layers) : [];
}

/** The places the scanner should cover with a source of its own (may be empty). */
export function corePlaces(): CorePlace[] {
  return current?.core_places ?? [];
}

export function layerLabel(layer: string | null | undefined, meta: Meta | null): string {
  if (!layer) return "";
  return (meta ?? current)?.layers?.[layer]?.de ?? layer;
}

export function topicLabel(code: string, meta: Meta | null): string {
  return meta?.topics?.[code]?.de ?? code;
}

/** Topic codes grouped by family, if the backend tells us the family; otherwise one group. */
export function topicGroups(meta: Meta | null): { family: string | null; label: string; codes: string[] }[] {
  const topics = meta?.topics ?? {};
  const fam = (code: string): string | null => topics[code]?.family ?? meta?.topic_family?.[code] ?? null;
  const groups = new Map<string | null, string[]>();
  for (const code of Object.keys(topics)) {
    const f = fam(code);
    groups.set(f, [...(groups.get(f) ?? []), code]);
  }
  const order = Object.keys(meta?.families ?? {});
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 99 : order.indexOf(a)) - (b === null ? 99 : order.indexOf(b)))
    .map(([family, codes]) => ({
      family,
      label: family ? (meta?.families?.[family]?.de ?? family) : "",
      codes,
    }));
}

export const RELATION_LABELS: Record<string, string> = {
  funding: "Förderung",
  commissioning: "Beauftragung",
  membership: "Mitgliedschaft",
  coordination: "Koordination",
  supervision: "Aufsicht",
  cooperation: "Kooperation",
  consultation: "Beratung",
  transfer: "Übergabe",
};

export function relationLabel(rel: string, meta: Meta | null): string {
  return meta?.relations?.[rel]?.de ?? RELATION_LABELS[rel] ?? rel;
}

export const ACTOR_LABELS: Record<ActorKind, string> = {
  authority: "Behörde",
  provider: "Träger & Dienste",
  forum: "Gremium",
  church: "Kirche",
  funder: "Fördergeber",
  programme: "Programm",
  media: "Medien",
  peer: "Vergleichsfall",
  other: "Sonstige",
};

export function actorLabel(k: string | null | undefined): string {
  if (!k) return ACTOR_LABELS.other;
  return ACTOR_LABELS[k as ActorKind] ?? k;
}

export const ENTITY_KIND_LABELS: Record<string, string> = {
  place: "Ort",
  organisation: "Organisation",
  forum: "Gremium",
  programme: "Programm",
  office: "Amt",
};

export const METHOD_LABELS: Record<string, string> = {
  rss: "RSS",
  page: "Seite",
  query: "Suche",
  diff: "Änderung",
  pdf: "PDF",
  newsletter: "Newsletter",
  api: "API",
  social: "Social Media",
};

export const COLLECTED_METHODS = ["rss", "page", "query", "diff", "pdf"];

const norm = (s: string) => s.normalize("NFC").toLocaleLowerCase("de").replace(/\s+/g, " ").trim();

/** Does a source's `places` entry name this place (by slug, name or alias)? */
export function placeMatches(place: string, m: CorePlace): boolean {
  const p = norm(place);
  return p === m.slug || p === norm(m.name) || m.aliases.some((a) => norm(a) === p);
}

/** Display name for an entity slug the calendar or a filter carries; the slug itself if unknown. */
export function slugName(slug: string | null | undefined): string {
  if (!slug) return "";
  return current?.entity_names?.[slug] ?? slug;
}

/** A short label for the graph: bracketed additions dropped, long names cut (the full name stays in the panel). */
export function shortName(_slug: string, name: string): string {
  const plain = name.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  return plain.length > 30 ? plain.slice(0, 28).trimEnd() + "…" : plain;
}

/**
 * Catalogue and calendar names are written "Publisher — Section". The interface sets such parts
 * apart with a colon, never with a dash.
 */
export function plainName(name: string | null | undefined): string {
  return (name ?? "").replace(/\s+[—–]\s+/g, ": ");
}

/** Only absolute http(s) URLs become links. Feed items, model output and catalogue entries
 * are all outside text; a `javascript:` URL in an href would run on click. */
export function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}
