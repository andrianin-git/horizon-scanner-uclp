import { Link, useParams } from "react-router-dom";
import { api, questionsCached } from "../api";
import { PageHeader } from "../components/PageHeader";
import { BalanceSpark, CitedSignalLine, Empty, Fail, Loading, MovementText, Quote, StrengthMark, TiltBar } from "../components/ui";
import { fmtDate, pick, useT } from "../i18n";
import { inPeriod, usePeriod, type Period } from "../period";
import type { Direction, JudgementOut, QuestionDetail, QuestionOut } from "../types";
import { useAsync } from "../useAsync";
import { balanceAt, evidenceIn, qNumber } from "../useQuestions";

/** The monitoring questions on the left, the chosen one opened on the right. */
export function Fragen() {
  const t = useT();
  const { id } = useParams();
  const { period } = usePeriod();
  const res = useAsync(() => questionsCached(), []);

  const body = () => {
    if (res.error) return <Fail error={res.error} retry={res.reload} emptyKey="q_none" />;
    if (!res.data) return <Loading />;
    const qs = [...res.data].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id.localeCompare(b.id));
    if (qs.length === 0) return <Empty k="q_none" />;
    const withN = qs.map((q) => ({ q, n: evidenceIn(q, period) }));
    const moved = withN.filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    const quiet = withN.filter((x) => x.n === 0);
    const current = id ?? moved[0]?.q.id ?? qs[0].id;
    return (
      <div className="flex flex-wrap items-start gap-x-9 gap-y-8">
        <nav className="flex-[1_1_340px] max-w-[440px] min-w-0" aria-label={t("nav_fragen")}>
          <ListHead label={t("q_with_new")} count={t("n_of", { a: moved.length, b: qs.length })} />
          {moved.length === 0 && <p className="rule mut py-3.5 px-3.5">{t("moving_none")}</p>}
          <ul>
            {moved.map(({ q, n }) => (
              <Item key={q.id} q={q} n={n} period={period} current={q.id === current} />
            ))}
          </ul>
          <ListHead label={t("q_without_new")} count={String(quiet.length)} className="mt-7" />
          <ul>
            {quiet.map(({ q }) => (
              <Item key={q.id} q={q} n={0} period={period} current={q.id === current} />
            ))}
          </ul>
        </nav>
        <QuestionSheet key={current} id={current} total={qs.length} period={period} />
      </div>
    );
  };

  return (
    <div className="fade-in">
      <PageHeader title={t("nav_fragen")} />
      {body()}
    </div>
  );
}

function ListHead({ label, count, className = "" }: { label: string; count: string; className?: string }) {
  return (
    <p className={`cap flex justify-between gap-3 px-3.5 pb-2 ${className}`}>
      <span>{label}</span>
      <span className="num mut">{count}</span>
    </p>
  );
}

function Item({ q, n, period, current }: { q: QuestionOut; n: number; period: Period; current: boolean }) {
  const t = useT();
  return (
    <li className="rule">
      <Link to={`/fragen/${q.id}`} aria-current={current ? "true" : undefined} className="hit grid grid-cols-[34px_minmax(0,1fr)] gap-y-3 px-3.5 py-3.5">
        <span className="num font-bold">{qNumber(q.id)}</span>
        <span>
          {pick(q, "title")}
          {n > 0 && <span className="new ml-2">{t("n_new", { n })}</span>}
        </span>
        {n > 0 ? (
          <span className="col-start-2">
            <TiltBar q={q} balance={balanceAt(q, period)} movement={q.movement} />
          </span>
        ) : (
          <MovementText q={q} movement={q.movement} className="col-start-2 -mt-2 text-[13.5px] leading-[20px] mut" />
        )}
      </Link>
    </li>
  );
}

function QuestionSheet({ id, total, period }: { id: string; total: number; period: Period }) {
  const t = useT();
  const res = useAsync(() => api.question(id), [id]);
  const frame = "sheet flex-[999_1_560px] min-w-0";
  if (res.error)
    return (
      <div className={frame}>
        <Fail error={res.error} retry={res.reload} emptyKey="q_none" />
      </div>
    );
  if (!res.data)
    return (
      <div className={frame}>
        <Loading />
      </div>
    );
  const q = res.data;
  const evidence = q.evidence ?? q.latest ?? [];
  const isNew = (j: JudgementOut) => inPeriod(j.signal?.published_at ?? j.created_at, period);
  const nNew = evidence.filter(isNew).length;
  const against = evidence.filter((j) => j.direction === "against");
  const pro = evidence.filter((j) => j.direction === "for");

  return (
    <article className={`${frame} flex flex-col gap-7`}>
      <header>
        <p className="meta">
          <span>{t("q_of", { n: qNumber(q.id), total })}</span>
          <span>{evidence.length === 1 ? t("n_evidence_1") : t("q_evidence_n", { n: evidence.length })}</span>
          {nNew > 0 && <span className="new">{t("n_new", { n: nNew })}</span>}
        </p>
        <h2 className="text-[30px] leading-[39px] font-light mt-2 max-w-[26ch]">{pick(q, "title")}</h2>
        <p className="mt-2 max-w-[70ch]">
          <span className="cap mut mr-2">{t("q_driver")}</span>
          {pick(q, "driver")}
        </p>
      </header>

      <div>
        <TiltBar q={q} balance={balanceAt(q, period)} movement={q.movement} size="l" />
        <p className="mt-3">
          <span className="cap mut mr-2">{t("q_movement_4w")}</span>
          <MovementText q={q} movement={q.movement} className="font-bold" />
        </p>
      </div>

      <div className="grid gap-x-9 gap-y-5 md:grid-cols-2">
        <Definition label={pick(q, "against_label")} text={pick(q, "against")} />
        <Definition label={pick(q, "for_label")} text={pick(q, "for")} />
      </div>
      {q.sources_de && (
        <p className="max-w-[80ch]">
          <span className="cap mut mr-2">{t("q_where")}</span>
          {q.sources_de}
        </p>
      )}

      <div>
        <h3 className="cap">{t("q_weeks")}</h3>
        <p className="mut text-[13.5px] mt-1 mb-2">{t("q_balance_hint")}</p>
        <div className="max-w-[620px]">
          <BalanceSpark series={q.series ?? []} q={q} size="l" />
        </div>
      </div>

      <div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
          <span className="cap">{t("q_evidence")}</span>
          <span className="new">{t("new_mark")}</span>
          <span className="mut text-[13.5px]">{t("new_mark_means")}</span>
        </p>
        <div className="grid gap-x-9 gap-y-8 md:grid-cols-2">
          <EvidenceColumn q={q} side="against" items={against} isNew={isNew} />
          <EvidenceColumn q={q} side="for" items={pro} isNew={isNew} />
        </div>
      </div>
    </article>
  );
}

function Definition({ label, text }: { label: string; text: string }) {
  const t = useT();
  return (
    <div>
      <h3 className="cap mut">{t("q_counts_for", { label })}</h3>
      <p className="mt-1.5">{text}</p>
    </div>
  );
}

function EvidenceColumn({ q, side, items, isNew }: { q: QuestionDetail; side: Direction; items: JudgementOut[]; isNew: (j: JudgementOut) => boolean }) {
  const t = useT();
  const label = pick(q, side === "for" ? "for_label" : "against_label");
  return (
    <div className="min-w-0">
      <h4 className="flex items-baseline justify-between gap-3 font-bold pb-2 border-b-[1.5px] border-ink">
        <span>{label}</span>
        <span className="num font-normal mut">{items.length}</span>
      </h4>
      {items.length === 0 ? (
        <p className="mut py-3.5">{t("q_no_evidence")}</p>
      ) : (
        <ul>
          {items.map((j, i) => (
            <li key={j.id} className={`grid grid-cols-[70px_minmax(0,1fr)] gap-x-2 py-4 ${i > 0 ? "rule" : ""}`}>
              <span>
                <span className={`cap num ${isNew(j) ? "new" : ""}`}>{fmtDate(j.signal?.published_at ?? j.created_at)}</span>
              </span>
              <div className="min-w-0">
                <Quote text={j.quote} className="text-[16.5px] leading-[25px]" />
                <p className="text-[14px] leading-[21px] mt-2">{pick(j, "rationale")}</p>
                <div className="text-[14px] leading-[21px] mt-2">
                  <CitedSignalLine s={j.signal} />
                </div>
                <p className="meta mt-1">
                  <StrengthMark strength={j.strength} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
