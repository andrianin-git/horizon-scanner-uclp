import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, isNotFound } from "../api";
import { PageHeader } from "../components/PageHeader";
import { CitedSignalLine, Empty, Fail, Loading, Quote, Section } from "../components/ui";
import { actorLabel, ENTITY_KIND_LABELS, relationLabel, shortName } from "../domain";
import { pick, useT, type Key } from "../i18n";
import { ACTOR_KINDS, type ActorKind, type Meta, type NetEdge, type NetNode, type Network, type NetworkGap } from "../types";
import { useAsync } from "../useAsync";

type SimNode = SimulationNodeDatum & { slug: string; node: NetNode; r: number; label: string };
type LinkKind = "report" | "signal" | "missing";
type DrawLink = { key: string; kind: LinkKind; a: string; b: string; edge?: NetEdge; gap?: NetworkGap };
type SimLink = DrawLink & SimulationLinkDatum<SimNode>;

const CHAR_W = 6.2; // approx. width of an 11px Roboto character, for label bounds

/** Consecutive pairs of a "missing_edge" gap's actors become dashed links: there is no Edge row for them. */
function missingPairs(gaps: NetworkGap[], have: Set<string>): { a: string; b: string; gap: NetworkGap }[] {
  const out: { a: string; b: string; gap: NetworkGap }[] = [];
  for (const g of gaps) {
    if (g.kind !== "missing_edge") continue;
    const slugs = (g.actor_slugs ?? []).filter((s) => have.has(s));
    for (let i = 0; i + 1 < slugs.length; i++) out.push({ a: slugs[i], b: slugs[i + 1], gap: g });
  }
  return out;
}

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Node mark plus its label to the right: what must not overlap another node's. */
function nodeBox(n: SimNode, pad = 3): Box {
  const x = n.x ?? 0, y = n.y ?? 0;
  const h = Math.max(n.r, 7);
  return { x0: x - n.r - pad, y0: y - h - pad, x1: x + n.r + 4 + n.label.length * CHAR_W + pad, y1: y + h + pad };
}

function bounds(nodes: SimNode[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const n of nodes) {
    const r = nodeBox(n, 0);
    b.x0 = Math.min(b.x0, r.x0);
    b.y0 = Math.min(b.y0, r.y0);
    b.x1 = Math.max(b.x1, r.x1);
    b.y1 = Math.max(b.y1, r.y1);
  }
  return b;
}

/** Push apart nodes whose circle+label boxes overlap, along the axis of least overlap. */
function separate(nodes: SimNode[], passes = 60) {
  for (let p = 0; p < passes; p++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodeBox(nodes[i]), b = nodeBox(nodes[j]);
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const ni = nodes[i], nj = nodes[j];
        if (oy <= ox) {
          const d = (oy / 2 + 0.5) * ((ni.y ?? 0) <= (nj.y ?? 0) ? 1 : -1);
          ni.y = (ni.y ?? 0) - d;
          nj.y = (nj.y ?? 0) + d;
        } else {
          const d = (ox / 2 + 0.5) * ((ni.x ?? 0) <= (nj.x ?? 0) ? 1 : -1);
          ni.x = (ni.x ?? 0) - d;
          nj.x = (nj.x ?? 0) + d;
        }
      }
    }
    if (!moved) break;
  }
}

/**
 * Lay out each connected cluster on its own (one hub and its bodies, a funder and its projects …),
 * remove label overlaps, then shelf-pack the clusters, largest first, into rows.
 */
function layout(net: Network) {
  const nodes: SimNode[] = net.nodes.map((n) => ({
    slug: n.slug,
    node: n,
    r: 5 + Math.sqrt(Math.max(0, n.degree)) * 2.4 + Math.min(4, Math.sqrt(Math.max(0, n.signals_30d ?? 0))),
    label: shortName(n.slug, n.name),
  }));
  const bySlug = new Map(nodes.map((n) => [n.slug, n]));
  const links: DrawLink[] = [];
  for (const e of net.edges) {
    if (!bySlug.has(e.a) || !bySlug.has(e.b) || e.a === e.b) continue;
    links.push({ key: e.id, kind: e.origin === "signal" ? "signal" : "report", a: e.a, b: e.b, edge: e });
  }
  for (const m of missingPairs(net.gaps, new Set(bySlug.keys()))) {
    links.push({ key: `gap-${m.gap.id}-${m.a}-${m.b}`, kind: "missing", a: m.a, b: m.b, gap: m.gap });
  }
  const degree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const l of links) {
    for (const k of [l.a, l.b]) degree.set(k, (degree.get(k) ?? 0) + 1);
    adj.set(l.a, [...(adj.get(l.a) ?? []), l.b]);
    adj.set(l.b, [...(adj.get(l.b) ?? []), l.a]);
  }
  const deg = (k: string) => degree.get(k) ?? 0;

  // connected components
  const seen = new Set<string>();
  const comps: SimNode[][] = [];
  for (const n of nodes) {
    if (seen.has(n.slug)) continue;
    const members: SimNode[] = [];
    const stack = [n.slug];
    seen.add(n.slug);
    while (stack.length) {
      const cur = stack.pop()!;
      members.push(bySlug.get(cur)!);
      for (const nb of adj.get(cur) ?? []) {
        if (!seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    comps.push(members);
  }

  const placed: { members: SimNode[]; b: Box }[] = [];
  for (const members of comps) {
    if (members.length > 1) {
      const inComp = new Set(members.map((m) => m.slug));
      // d3 replaces source/target with node objects; give it copies so the drawn links stay plain.
      const simLinks: SimLink[] = links.filter((l) => inComp.has(l.a)).map((l) => ({ ...l, source: l.a, target: l.b }));
      forceSimulation<SimNode>(members)
        .force(
          "link",
          forceLink<SimNode, SimLink>(simLinks)
            .id((d) => d.slug)
            // Hubs get longer spokes, so their leaves (and leaf labels) do not pile up.
            .distance((l) => (l.kind === "missing" ? 110 : Math.min(130, 50 + 9 * Math.max(deg(l.a), deg(l.b)))))
            .strength(0.7),
        )
        .force("charge", forceManyBody<SimNode>().strength(-260))
        .force("collide", forceCollide<SimNode>().radius((d) => d.r + 14))
        .force("x", forceX<SimNode>(0).strength(0.04))
        .force("y", forceY<SimNode>(0).strength(0.06))
        .stop()
        .tick(360);
      separate(members);
    } else {
      members[0].x = 0;
      members[0].y = 0;
    }
    placed.push({ members, b: bounds(members) });
  }

  // Shelf packing: biggest cluster first, rows no wider than the widest cluster (or 820).
  placed.sort((a, b) => b.members.length - a.members.length || b.b.x1 - b.b.x0 - (a.b.x1 - a.b.x0));
  const GAP = 34;
  const rowW = Math.max(820, ...placed.map((p) => p.b.x1 - p.b.x0));
  let cx = 0, cy = 0, rowH = 0;
  for (const p of placed) {
    const w = p.b.x1 - p.b.x0, h = p.b.y1 - p.b.y0;
    if (cx > 0 && cx + w > rowW) {
      cx = 0;
      cy += rowH + GAP;
      rowH = 0;
    }
    const dx = cx - p.b.x0, dy = cy - p.b.y0;
    for (const n of p.members) {
      n.x = (n.x ?? 0) + dx;
      n.y = (n.y ?? 0) + dy;
    }
    cx += w + GAP;
    rowH = Math.max(rowH, h);
  }

  const b = nodes.length ? bounds(nodes) : { x0: 0, y0: 0, x1: 100, y1: 100 };
  return { nodes, links, box: { x: b.x0 - 12, y: b.y0 - 12, w: b.x1 - b.x0 + 24, h: b.y1 - b.y0 + 24 } };
}

const INK = "var(--color-ink)";
const BG = "var(--color-bg)";

/**
 * One mark per kind of actor, so the graph needs no colour: authority a square, forum a circle,
 * provider a diamond, programme a ring with a centre, funder a bar, church a cross, media a triangle,
 * comparison case a triangle pointing down, anything else a small dot. Filled: named in the report;
 * outlined: found in a signal.
 */
function ActorMark({ kind, r, filled }: { kind: string | null | undefined; r: number; filled: boolean }) {
  const paint = filled ? { fill: INK, stroke: INK, strokeWidth: 1 } : { fill: BG, stroke: INK, strokeWidth: 1.75 };
  const join = { strokeLinejoin: "miter" as const };
  switch (kind ?? "other") {
    case "authority":
      return <rect x={-r * 0.88} y={-r * 0.88} width={r * 1.76} height={r * 1.76} {...paint} />;
    case "forum":
      return <circle r={r} {...paint} />;
    case "provider":
      return <path d={`M0 ${-r * 1.15}L${r * 1.15} 0L0 ${r * 1.15}L${-r * 1.15} 0Z`} {...paint} {...join} />;
    case "programme":
      return (
        <>
          <circle r={r - (filled ? 1.25 : 0.5)} fill={BG} stroke={INK} strokeWidth={filled ? 2.5 : 1.25} />
          <circle r={Math.max(1.6, r * 0.32)} fill={INK} />
        </>
      );
    case "funder":
      return <rect x={-r * 1.25} y={-r * 0.62} width={r * 2.5} height={r * 1.24} {...paint} />;
    case "church": {
      const a = r * 1.1;
      const b = r * 0.36;
      return <path d={`M${-b} ${-a}H${b}V${-b}H${a}V${b}H${b}V${a}H${-b}V${b}H${-a}V${-b}H${-b}Z`} {...paint} {...join} />;
    }
    case "media":
      return <path d={`M0 ${-r * 1.1}L${r * 1.1} ${r * 0.85}H${-r * 1.1}Z`} {...paint} {...join} />;
    case "peer":
      return <path d={`M0 ${r * 1.1}L${r * 1.1} ${-r * 0.85}H${-r * 1.1}Z`} {...paint} {...join} />;
    default:
      return <circle r={Math.max(3, r * 0.62)} {...paint} />;
  }
}

function MarkSample({ kind, filled = true }: { kind: string; filled?: boolean }) {
  return (
    <svg width={22} height={18} viewBox="-11 -9 22 18" aria-hidden className="shrink-0">
      <ActorMark kind={kind} r={6} filled={filled} />
    </svg>
  );
}

const DASH: Record<LinkKind, string | undefined> = { report: undefined, signal: "7 3 1.5 3", missing: "5 5" };

export function Netz({ meta }: { meta: Meta | null }) {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const selected = sp.get("akteur");
  const res = useAsync(() => api.network(), []);
  const graph = useMemo(() => (res.data ? layout(res.data) : null), [res.data]);
  const [hover, setHover] = useState<string | null>(null);

  function select(slug: string | null) {
    const next = new URLSearchParams(sp);
    if (slug && slug !== selected) next.set("akteur", slug);
    else next.delete("akteur");
    setSp(next, { replace: true });
  }

  const page = (children: ReactNode) => (
    <div className="fade-in">
      <PageHeader title={t("nav_netz")} period={false} />
      {children}
    </div>
  );

  if (res.error) return page(<Fail error={res.error} retry={res.reload} emptyKey="net_empty" />);
  if (!res.data || !graph) return page(<Loading />);
  const net = res.data;
  if (net.nodes.length === 0) return page(<Empty k="net_empty" />);

  const bySlug = new Map(graph.nodes.map((n) => [n.slug, n]));
  const neighbours = new Set<string>();
  if (selected) for (const l of graph.links) if (l.a === selected || l.b === selected) neighbours.add(l.a === selected ? l.b : l.a);
  const kindsPresent = ACTOR_KINDS.filter((k) => net.nodes.some((n) => (n.actor_kind ?? "other") === k));
  const unknownKinds = [...new Set(net.nodes.map((n) => n.actor_kind ?? "other").filter((k) => !ACTOR_KINDS.includes(k as ActorKind)))];
  const gapsSorted = [...net.gaps].sort((a, b) => Number(b.kind === "missing_edge") - Number(a.kind === "missing_edge"));

  return page(
    <>
      <p className="max-w-[75ch] mb-7">{t("net_lead")}</p>

      <div className="flex flex-wrap items-start gap-x-9 gap-y-7">
        <div className="flex-[999_1_520px] min-w-0">
          <div className="rule-strong overflow-x-auto pt-2">
            <svg
              viewBox={`${graph.box.x} ${graph.box.y} ${graph.box.w} ${graph.box.h}`}
              className="block w-full h-auto max-h-[80vh] mx-auto"
              // Never scale above 1:1, so labels stay at their set size on wide screens.
              style={{ maxWidth: graph.box.w, minWidth: Math.min(graph.box.w, 700) }}
              role="group"
              aria-label={t("nav_netz")}
              onClick={(e) => {
                if (e.target === e.currentTarget) select(null);
              }}
            >
              {graph.links.map((l) => {
                const s = bySlug.get(l.a)!;
                const tg = bySlug.get(l.b)!;
                const x1 = s.x ?? 0, y1 = s.y ?? 0, x2 = tg.x ?? 0, y2 = tg.y ?? 0;
                const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
                const incident = selected && (l.a === selected || l.b === selected);
                const dim = selected && !incident;
                const showLabel = hover === l.key || incident;
                const rel = l.kind === "missing" ? t("net_missing") : relationLabel(l.edge!.relation, meta);
                return (
                  <g key={l.key} opacity={dim ? 0.16 : 1} onMouseEnter={() => setHover(l.key)} onMouseLeave={() => setHover(null)}>
                    <title>{`${s.node.name}, ${rel}, ${tg.node.name}`}</title>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={10} />
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeOpacity={incident ? 1 : 0.6} strokeWidth={incident ? 1.8 : 1.1} strokeDasharray={DASH[l.kind]} />
                    {l.kind === "signal" && <circle cx={mx} cy={my} r={2.6} fill={INK} />}
                    {l.kind === "missing" && (
                      <g>
                        <rect x={mx - 7.5} y={my - 7.5} width={15} height={15} fill="var(--color-mark)" />
                        <text x={mx} y={my + 3.8} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="var(--color-navy)">
                          ?
                        </text>
                      </g>
                    )}
                    {showLabel && (
                      <text x={mx} y={my - (l.kind === "missing" ? 12 : 6)} textAnchor="middle" fontSize={10.5} fontWeight={500} fill={INK} className="halo" style={{ pointerEvents: "none" }}>
                        {rel}
                      </text>
                    )}
                  </g>
                );
              })}
              {graph.nodes.map((n) => {
                const isSel = n.slug === selected;
                const dim = selected && !isSel && !neighbours.has(n.slug);
                return (
                  <g
                    key={n.slug}
                    transform={`translate(${n.x ?? 0},${n.y ?? 0})`}
                    opacity={dim ? 0.3 : 1}
                    className="cursor-pointer focus:outline-none"
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSel}
                    aria-label={`${n.node.name}, ${actorLabel(n.node.actor_kind)}`}
                    onClick={() => select(n.slug)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        select(n.slug);
                      }
                    }}
                  >
                    <title>{n.node.name}</title>
                    {isSel && <rect x={-n.r - 5} y={-n.r - 5} width={(n.r + 5) * 2 + n.label.length * CHAR_W + 6} height={(n.r + 5) * 2} fill="var(--color-mint)" />}
                    <ActorMark kind={n.node.actor_kind} r={n.r} filled={n.node.seeded} />
                    <text x={n.r + 4} y={3.8} fontSize={11} fontWeight={isSel ? 700 : 400} fill={isSel ? "var(--color-navy)" : INK} className={isSel ? undefined : "halo"}>
                      {n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <Legend kinds={[...kindsPresent, ...unknownKinds]} />
        </div>

        <aside className="flex-[1_1_300px] max-w-[460px] min-w-0 lg:sticky lg:top-6">
          {selected ? (
            <ActorPanel slug={selected} net={net} meta={meta} onSelect={select} />
          ) : (
            <div className="sheet">
              <p>{t("net_pick")}</p>
            </div>
          )}
        </aside>
      </div>

      <Section className="mt-9" title={t("net_forums")}>
        <div className="overflow-x-auto">
          <table className="data min-w-[760px]">
            <thead>
              <tr>
                <th>{t("net_forum")}</th>
                <th>{t("net_convener")}</th>
                <th>{t("net_attendance")}</th>
                <th>{t("net_minutes")}</th>
                <th>{t("net_treatment")}</th>
              </tr>
            </thead>
            <tbody>
              {net.forums.map((f) => (
                <tr key={f.slug}>
                  <td className="font-bold">
                    <button type="button" className="link text-left" onClick={() => select(f.slug)}>
                      {f.name}
                    </button>
                  </td>
                  <td>{f.convener_de}</td>
                  <td>
                    <YesNo v={f.attendance_visible} />
                  </td>
                  <td>
                    <YesNo v={f.public_minutes} />
                  </td>
                  <td className="max-w-[44ch]">
                    {pick(f, "treatment")}
                    {f.brief_ref && (
                      <span className="mut text-[13px] ml-1.5">
                        {t("footnote")} {f.brief_ref}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section className="mt-9" title={t("net_gaps")} hint={t("net_gaps_lead")}>
        <ol className="grid gap-x-10 md:grid-cols-2">
          {gapsSorted.map((g) => {
            const missing = g.kind === "missing_edge";
            return (
              <li key={g.id} className={`py-3.5 ${missing ? "md:col-span-2 border-t-[1.5px] border-dashed border-ink" : "rule"}`}>
                <p className="cap mut">{t(gapKindKey(g.kind))}</p>
                <h3 className={missing ? "text-[19px] leading-[27px] font-medium mt-1" : "font-bold mt-1"}>{pick(g, "title")}</h3>
                <p className={`mt-1 max-w-[80ch] ${missing ? "" : "text-[14.5px] leading-[22px]"}`}>{pick(g, "detail")}</p>
                {g.actor_slugs?.length > 0 && (
                  <p className="meta mt-2">
                    {g.actor_slugs.map((s) => (
                      <button type="button" key={s} className="link" onClick={() => select(s)}>
                        {net.nodes.find((n) => n.slug === s)?.name ?? s}
                      </button>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </Section>
    </>,
  );
}

function gapKindKey(kind: string): Key {
  if (kind === "missing_edge") return "gap_missing_edge";
  if (kind === "not_found") return "gap_not_found";
  return "gap_interview";
}

function YesNo({ v }: { v: boolean }) {
  const t = useT();
  return v ? <span className="font-bold">{t("yes")}</span> : <span className="mut">{t("no")}</span>;
}

function Legend({ kinds }: { kinds: string[] }) {
  const t = useT();
  const sample = (kind: LinkKind) => (
    <svg width={44} height={16} aria-hidden className="shrink-0">
      <line x1={2} x2={42} y1={8} y2={8} stroke={INK} strokeWidth={1.3} strokeDasharray={DASH[kind]} />
      {kind === "signal" && <circle cx={22} cy={8} r={2.6} fill={INK} />}
      {kind === "missing" && <rect x={16} y={2} width={12} height={12} fill="var(--color-mark)" />}
    </svg>
  );
  const item = "inline-flex items-center gap-2";
  return (
    <div className="rule mt-3 pt-3 flex flex-col gap-2 text-[13.5px] leading-[20px]">
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {kinds.map((k) => (
          <li key={k} className={item}>
            <MarkSample kind={k} />
            {actorLabel(k)}
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        <li className={item}>
          <MarkSample kind="forum" />
          {t("net_seeded")}
        </li>
        <li className={item}>
          <MarkSample kind="forum" filled={false} />
          {t("net_discovered")}
        </li>
        <li className={item}>
          {sample("report")}
          {t("net_edge_report")}
        </li>
        <li className={item}>
          {sample("signal")}
          {t("net_edge_signal")}
        </li>
        <li className={item}>
          {sample("missing")}
          {t("net_edge_missing")}
        </li>
      </ul>
    </div>
  );
}

function Direction({ out }: { out: boolean }) {
  return (
    <svg aria-hidden width="18" height="10" viewBox="0 0 18 10" className={`inline-block align-baseline mx-1 ${out ? "" : "rotate-180"}`}>
      <path d="M0 5h16M12 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function ActorPanel({ slug, net, meta, onSelect }: { slug: string; net: Network; meta: Meta | null; onSelect: (s: string | null) => void }) {
  const t = useT();
  const node = net.nodes.find((n) => n.slug === slug) ?? null;
  const ent = useAsync(() => api.entity(slug), [slug]);
  const name = node?.name ?? ent.data?.name ?? slug;
  const kind = node?.kind ?? ent.data?.kind;
  const nameOf = (s: string) => net.nodes.find((n) => n.slug === s)?.name ?? s;
  const edges = net.edges.filter((e) => e.a === slug || e.b === slug);
  const gaps = net.gaps.filter((g) => g.actor_slugs?.includes(slug));
  const timeline = ent.data?.timeline ?? [];
  const h3 = "cap mt-7 mb-1";

  return (
    <div className="sheet lg:max-h-[calc(100vh-48px)] lg:overflow-y-auto">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="meta items-center">
            {node && (
              <span className="inline-flex items-center gap-2">
                <MarkSample kind={node.actor_kind ?? "other"} filled={node.seeded} />
                {actorLabel(node.actor_kind)}
              </span>
            )}
            {!node && kind && <span>{ENTITY_KIND_LABELS[kind] ?? kind}</span>}
            {node && <span>{node.seeded ? t("net_seeded") : t("net_discovered")}</span>}
          </p>
          <h2 className="text-[24px] leading-[31px] font-light mt-1.5">{name}</h2>
          {node && node.signals_30d > 0 && <p className="mut text-[13.5px] mt-1">{t("net_n_items", { n: node.signals_30d })}</p>}
        </div>
        <button type="button" className="hit icon-btn shrink-0 -mr-2 -mt-2" onClick={() => onSelect(null)} aria-label={t("net_close")} title={t("net_close")}>
          <svg aria-hidden width="14" height="14" viewBox="0 0 14 14">
            <path d="M1 1l12 12M13 1L1 13" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>

      <h3 className={h3}>{t("net_links")}</h3>
      {edges.length === 0 ? (
        <p className="mut">{t("net_no_links")}</p>
      ) : (
        <ul className="text-[14.5px] leading-[22px]">
          {edges.map((e, i) => {
            const out = e.a === slug;
            const other = out ? e.b : e.a;
            return (
              <li key={e.id} className={`${i ? "rule" : ""} py-3`}>
                <div>
                  <span className="font-bold">{relationLabel(e.relation, meta)}</span>
                  <Direction out={out} />
                  <button type="button" className="link text-left" onClick={() => onSelect(other)}>
                    {nameOf(other)}
                  </button>
                </div>
                {pick(e, "evidence") && <p className="mt-1">{pick(e, "evidence")}</p>}
                {e.quote && <Quote text={e.quote} className="mt-1.5 border-l-2 border-ink pl-3" />}
                {e.signal && (
                  <div className="mt-1.5">
                    <CitedSignalLine s={e.signal} meta={meta} />
                  </div>
                )}
                <p className="mut text-[13px] mt-1">
                  {e.origin === "signal" ? t("from_signal") : t("from_report")}
                  {e.brief_ref ? `, ${t("footnote")} ${e.brief_ref}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {gaps.length > 0 && (
        <>
          <h3 className={h3}>{t("net_gaps_of")}</h3>
          <ul className="text-[14.5px] leading-[22px]">
            {gaps.map((g, i) => (
              <li key={g.id} className={`py-2.5 ${g.kind === "missing_edge" ? "border-t-[1.5px] border-dashed border-ink" : i ? "rule" : ""}`}>
                <span className="font-bold">{pick(g, "title")}</span>
                <p className="mt-0.5">{pick(g, "detail")}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className={h3}>{t("net_timeline")}</h3>
      {ent.loading && !ent.data ? (
        <p className="cap mut">{t("loading")}</p>
      ) : ent.error && !isNotFound(ent.error) ? (
        <p className="mut text-[13.5px]">{ent.error.message}</p>
      ) : timeline.length === 0 ? (
        <p className="mut">{t("net_no_timeline")}</p>
      ) : (
        <ul className="text-[14.5px] leading-[22px]">
          {timeline.slice(0, 15).map((s, i) => (
            <li key={s.id} className={`${i ? "rule" : ""} py-2.5`}>
              <CitedSignalLine s={s} meta={meta} />
            </li>
          ))}
          {timeline.length > 15 && (
            <li className="rule pt-3">
              <Link to={`/signale?entity=${encodeURIComponent(slug)}`} className="link font-bold">
                {t("net_all_items", { n: timeline.length })}
              </Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
