// Pivot readings into chart data: pick what goes across the bottom (columns),
// what each line / bar colour stands for (rows), and how to combine values.
import type { Entry, GroupSelection } from "@/types";
import { SAMPLES, TIMEPOINTS } from "@/lib/config";
import { isFlagged, isLive } from "@/lib/readings";
import { mean, median } from "@/lib/utils";
import { GROUPS } from "@/services/sampleData";

export type Dimension = "tp" | "s" | "g" | "by";
export type SeriesDimension = Dimension | "none";
export type Aggregate = "mean" | "median" | "min" | "max" | "count";
export type ChartKind = "line" | "bar";

export interface ChartConfig {
  kind: ChartKind;
  x: Dimension;
  series: SeriesDimension;
  agg: Aggregate;
  labels: boolean;
}

export const DIMENSION_LABELS: Record<Dimension, string> = { tp: "Timepoint", s: "Sample", g: "Group", by: "Person" };
export const AGGREGATE_LABELS: Record<Aggregate, string> = {
  mean: "Average",
  median: "Median",
  min: "Lowest",
  max: "Highest",
  count: "Number of readings",
};

export const PRESETS: { id: string; label: string; hint: string; cfg: ChartConfig; allGroupsOnly?: boolean }[] = [
  { id: "time", label: "Over time", hint: "One line per sample", cfg: { kind: "line", x: "tp", series: "s", agg: "mean", labels: false } },
  { id: "sample", label: "By sample", hint: "Bars for each timepoint", cfg: { kind: "bar", x: "s", series: "tp", agg: "mean", labels: true } },
  { id: "groups", label: "Group averages", hint: "Compare the groups", cfg: { kind: "line", x: "tp", series: "g", agg: "mean", labels: true }, allGroupsOnly: true },
  { id: "people", label: "Readings per person", hint: "Who logged how many", cfg: { kind: "bar", x: "by", series: "none", agg: "count", labels: true } },
];

export const sameConfig = (a: ChartConfig, b: ChartConfig) =>
  a.kind === b.kind && a.x === b.x && a.series === b.series && a.agg === b.agg && a.labels === b.labels;

/** Group is only a useful dimension when looking at every group. */
export function dimensionsFor(scope: GroupSelection): Dimension[] {
  return scope === "ALL" ? ["tp", "s", "g", "by"] : ["tp", "s", "by"];
}

export function normalizeConfig(cfg: ChartConfig, scope: GroupSelection): ChartConfig {
  const dims = dimensionsFor(scope);
  const x = dims.includes(cfg.x) ? cfg.x : "tp";
  const series = cfg.series === "none" || (dims.includes(cfg.series) && cfg.series !== x) ? cfg.series : "none";
  return { ...cfg, x, series };
}

export interface Category {
  key: string;
  label: string;
}
export interface PivotCell {
  v: number;
  n: number;
  flag: boolean;
}
export interface PivotSeries {
  key: string;
  name: string;
  color: string;
  cells: (PivotCell | null)[];
}
export interface Pivot {
  categories: Category[];
  series: PivotSeries[];
  agg: Aggregate;
  yLabel: string;
}

const PALETTE = [1, 2, 3, 4, 5, 6].map((i) => `var(--s${i})`);
const SINGLE = "#1597B5";

/** Light-to-dark teal steps, for ordered rows such as timepoints. */
function ramp(n: number) {
  const a = [0x9b, 0xe3, 0xf3];
  const b = [0x0b, 0x5e, 0x72];
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    return "#" + a.map((x, j) => Math.round(x + (b[j] - x) * t).toString(16).padStart(2, "0")).join("");
  });
}

const labelOf = (d: Dimension, key: string) =>
  d === "tp" ? `${key} min` : d === "s" ? `S${key}` : d === "g" ? `Group ${key}` : key;

function categoriesFor(d: Dimension, rows: Entry[], scope: GroupSelection): Category[] {
  const keys =
    d === "tp"
      ? TIMEPOINTS.map(String)
      : d === "s"
        ? SAMPLES.map(String)
        : d === "g"
          ? GROUPS.filter((g) => scope === "ALL" || g.id === scope).map((g) => g.id)
          : [...new Set(rows.map((e) => e.by))].sort();
  return keys.map((key) => ({ key, label: labelOf(d, key) }));
}

function aggregate(vals: number[], agg: Aggregate) {
  switch (agg) {
    case "mean":
      return mean(vals);
    case "median":
      return median(vals);
    case "min":
      return Math.min(...vals);
    case "max":
      return Math.max(...vals);
    case "count":
      return vals.length;
  }
}

export function buildPivot(entries: Entry[], scope: GroupSelection, cfg: ChartConfig): Pivot {
  const rows = entries.filter((e) => isLive(e) && (scope === "ALL" || e.g === scope));
  const cats = categoriesFor(cfg.x, rows, scope);
  const sDim = cfg.series === cfg.x ? "none" : cfg.series;
  const sCats = sDim === "none" ? [{ key: "all", label: AGGREGATE_LABELS[cfg.agg] }] : categoriesFor(sDim, rows, scope);
  const colors = sDim === "none" ? [SINGLE] : sDim === "tp" ? ramp(sCats.length) : sCats.map((_, i) => PALETTE[i % PALETTE.length]);

  const series = sCats.map((sc, i) => ({
    key: sc.key,
    name: sc.label,
    color: colors[i],
    cells: cats.map((c) => {
      const hit = rows.filter((e) => String(e[cfg.x]) === c.key && (sDim === "none" || String(e[sDim]) === sc.key));
      if (!hit.length) return null;
      return { v: aggregate(hit.map((e) => e.v), cfg.agg), n: hit.length, flag: hit.some((e) => isFlagged(entries, e)) };
    }),
  }));

  return {
    categories: cats,
    series,
    agg: cfg.agg,
    yLabel: cfg.agg === "count" ? "Readings" : `Absorbance · ${AGGREGATE_LABELS[cfg.agg].toLowerCase()}`,
  };
}

export const formatValue = (v: number, agg: Aggregate) => (agg === "count" ? String(v) : v.toFixed(2));

/** A headline that states what the chart shows. */
export function chartTitle(p: Pivot, cfg: ChartConfig) {
  const cells = p.series.flatMap((s) => s.cells.flatMap((c, i) => (c ? [{ s, c, i }] : [])));
  if (!cells.length) return "Nothing logged for this view yet";

  if (cfg.x === "tp" && cfg.agg !== "count") {
    const changes = p.series.flatMap((s) => {
      const first = s.cells[0];
      const lastIdx = s.cells.findLastIndex((c) => c);
      const last = s.cells[lastIdx];
      return first && last && lastIdx > 0 && !first.flag && !last.flag ? [last.v / first.v - 1] : [];
    });
    if (!changes.length) return "Only the first timepoint is logged so far";
    const pct = mean(changes) * 100;
    return `Absorbance ${pct >= 0 ? "rises" : "falls"} ${Math.abs(pct).toFixed(0)}% on average from ${p.categories[0].label} to the latest reading`;
  }

  const top = cells.reduce((a, b) => (b.c.v > a.c.v ? b : a));
  const where = top.s.key === "all" ? p.categories[top.i].label : `${p.categories[top.i].label} at ${top.s.name}`;
  if (cfg.agg === "count") return `${where} has the most readings (${top.c.v})`;
  return `${where} is highest at ${top.c.v.toFixed(2)}${top.c.flag ? ", and it’s flagged for a check" : ""}`;
}
