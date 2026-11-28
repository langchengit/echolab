// Pure domain logic for readings: flags, ordering, filtering, CSV.
import type { Column, Entry, GroupId, SortState } from "@/types";
import { FLAG_THRESHOLD, SAMPLES, TIMEPOINTS } from "@/lib/config";
import { median } from "@/lib/utils";
import { GROUPS } from "@/services/sampleData";

export const isLive = (e: Entry) => e.st !== "replaced";
export const groupOf = (id: GroupId) => GROUPS.find((g) => g.id === id)!;

export const liveValues = (entries: Entry[], g: GroupId, tp: number) =>
  entries.filter((e) => e.g === g && e.tp === tp && isLive(e)).map((e) => e.v);

export const groupMedian = (entries: Entry[], g: GroupId, tp: number) => median(liveValues(entries, g, tp));

export function isFlagged(entries: Entry[], e: Entry) {
  const m = groupMedian(entries, e.g, e.tp);
  return isLive(e) && m > 0 && Math.abs(e.v - m) / m > FLAG_THRESHOLD;
}

/** Flagged and not yet reviewed. */
export const needsCheck = (entries: Entry[], e: Entry) => isFlagged(entries, e) && !e.st;

export const nextTimepoint = (entries: Entry[], g: GroupId) =>
  TIMEPOINTS.find((tp) => liveValues(entries, g, tp).length < SAMPLES.length) ?? TIMEPOINTS.at(-1)!;

function sortValue(entries: Entry[], e: Entry, k: SortState["k"]) {
  if (k === "t") return e.id;
  if (k === "st") return needsCheck(entries, e) ? 0 : 1;
  return e[k];
}

export function visibleRows(
  entries: Entry[],
  opts: { group: GroupId; query: string; flaggedOnly: boolean; sort: SortState },
) {
  const q = opts.query.trim().toLowerCase();
  let rows = entries.filter((e) => e.g === opts.group);
  if (q)
    rows = rows.filter((e) =>
      [`s${e.s}`, `sample ${e.s}`, e.by, e.src, `${e.tp} min`, e.v.toFixed(2)].some((x) =>
        x.toLowerCase().includes(q),
      ),
    );
  if (opts.flaggedOnly) rows = rows.filter((e) => needsCheck(entries, e));
  const { k, d } = opts.sort;
  return rows.sort((a, b) => {
    const x = sortValue(entries, a, k);
    const y = sortValue(entries, b, k);
    return (x < y ? -1 : x > y ? 1 : 0) * d || b.id - a.id;
  });
}

export function toCsv(rows: Entry[], cols: Column[]) {
  const c = cols.filter((x) => x.show && x.k !== "st");
  const fmt = (e: Entry, k: Column["k"]) => (k === "s" ? `S${e.s}` : k === "v" ? e.v.toFixed(2) : String(e[k]));
  return [c.map((x) => x.l).join(","), ...rows.map((e) => c.map((x) => fmt(e, x.k)).join(","))].join("\n");
}
