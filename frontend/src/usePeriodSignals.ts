import { api } from "./api";
import type { Period } from "./period";
import { layers } from "./domain";
import type { Layer, Signal } from "./types";
import { useAsync } from "./useAsync";

export interface PeriodSignals {
  total: number;
  counts: Record<Layer, number>;
  /** The strongest signals of the period, by score (at most 200). */
  top: Signal[];
}

/** How many signals each layer has in the period, and the strongest of them. */
export function usePeriodSignals(period: Period) {
  return useAsync<PeriodSignals>(async () => {
    const range = { since: period.from, until: period.to };
    const all = await api.signals({ ...range, sort: "score", per_page: 200 });
    const counts = Object.fromEntries(layers().map((l) => [l, 0])) as Record<Layer, number>;
    if (all.total <= all.items.length) {
      for (const s of all.items) if (s.layer && s.layer in counts) counts[s.layer] += 1;
    } else {
      // More than one page: ask for each layer's total instead of counting what was loaded.
      await Promise.all(
        layers().map(async (layer) => {
          counts[layer] = (await api.signals({ ...range, layer, per_page: 1 })).total;
        }),
      );
    }
    return { total: all.total, counts, top: all.items };
  }, [period.from, period.to]);
}
