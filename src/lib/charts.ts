import type { Entry, GroupSelection, Series } from "@/types";
import { SAMPLES, TIMEPOINTS } from "@/lib/config";
import { isFlagged, isLive, liveValues } from "@/lib/readings";
import { mean, median } from "@/lib/utils";
import { GROUPS } from "@/services/sampleData";

export function buildSeries(entries: Entry[], group: GroupSelection): Series[] {
  if (group === "ALL")
    return GROUPS.map((g, i) => ({
      key: g.id,
      name: g.name,
      color: `var(--s${i + 1})`,
      pts: TIMEPOINTS.flatMap((tp) => {
        const v = liveValues(entries, g.id, tp);
        return v.length ? [{ tp, v: mean(v) }] : [];
      }),
    }));
  return SAMPLES.map((s, i) => ({
    key: `S${s}`,
    name: `S${s}`,
    color: `var(--s${i + 1})`,
    pts: TIMEPOINTS.flatMap((tp) => {
      const e = entries.find((x) => x.g === group && x.s === s && x.tp === tp && isLive(x));
      return e ? [{ tp, v: e.v, flag: isFlagged(entries, e) }] : [];
    }),
  }));
}

/** A headline that states what the chart shows. */
export function chartTitle(series: Series[], mode: "time" | "bar", tp: number) {
  const shown = series.filter((s) => s.pts.length);
  if (mode === "time") {
    const both = shown
      .map((s) => ({ a: s.pts.find((p) => p.tp === 0), b: s.pts.at(-1) }))
      .filter((x) => x.a && x.b && x.b.tp > 0 && !x.a.flag && !x.b.flag);
    if (!both.length) return "Only the first timepoint is logged so far";
    const ch = mean(both.map((x) => x.b!.v / x.a!.v - 1)) * 100;
    return `Absorbance ${ch >= 0 ? "rises" : "falls"} ${Math.abs(ch).toFixed(0)}% on average from 0 min to the latest reading`;
  }
  const vals = shown.flatMap((s) => {
    const p = s.pts.find((x) => x.tp === tp);
    return p ? [{ n: s.name, p }] : [];
  });
  if (!vals.length) return `Nothing logged at ${tp} min yet`;
  const fl = vals.find((x) => x.p.flag);
  if (fl) return `${fl.n} is ${(fl.p.v / median(vals.map((x) => x.p.v))).toFixed(1)}× the median at ${tp} min`;
  const v = vals.map((x) => x.p.v);
  return `Readings at ${tp} min range from ${Math.min(...v).toFixed(2)} to ${Math.max(...v).toFixed(2)}`;
}
