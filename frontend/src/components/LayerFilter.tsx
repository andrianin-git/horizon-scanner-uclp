import { layerLabel, layers } from "../domain";
import { useT } from "../i18n";
import type { Layer, Meta } from "../types";

/**
 * The layers as a column on the left; the page's right side follows the choice.
 * A layer with nothing in it stays listed, muted, so the column never changes shape.
 */
export function LayerFilter({
  value,
  onChange,
  counts,
  allCount,
  meta,
  hint,
}: {
  value: Layer | "";
  onChange: (l: Layer | "") => void;
  /** What to show at the right of each row: a number, or text such as "17 von 18". */
  counts: Partial<Record<Layer, number | string>>;
  allCount: number | string;
  meta: Meta | null;
  /** What the right-hand figures count, when it is not plain signals. */
  hint?: string;
}) {
  const t = useT();
  const row = "hit flex items-center justify-between gap-3 w-full min-h-[44px] px-3 py-1.5 text-left";
  return (
    <div role="group" aria-label={t("layer")} className="flex flex-col gap-px">
      <p className="cap mut flex justify-between gap-3 px-3 pb-2">
        <span>{t("layer")}</span>
        {hint && <span>{hint}</span>}
      </p>
      <button type="button" className={row} aria-pressed={value === ""} onClick={() => onChange("")}>
        <span className="font-bold">{t("all_layers")}</span>
        <span className="num mut shrink-0 whitespace-nowrap">{allCount}</span>
      </button>
      {layers().map((l) => {
        const c = counts[l];
        const empty = c === 0 || c === undefined;
        return (
          <button key={l} type="button" className={row} aria-pressed={value === l} onClick={() => onChange(l)}>
            <span className={empty ? "mut" : ""}>{layerLabel(l, meta)}</span>
            <span className="num mut shrink-0 whitespace-nowrap">{c ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
