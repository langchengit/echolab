"use client";

import { useEffect, useState } from "react";
import type { Column, ColumnKey, GroupByKey } from "@/types";
import { COLUMNS } from "@/lib/config";

const KEY = "benchlog-prefs";

function load(): { cols: Column[]; groupBy: GroupByKey } {
  const fallback = { cols: COLUMNS, groupBy: "" as GroupByKey };
  if (typeof window === "undefined") return fallback;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    const cols: Column[] = Array.isArray(saved.order)
      ? saved.order.flatMap((k: ColumnKey) => {
          const c = COLUMNS.find((x) => x.k === k);
          return c ? [{ ...c, show: !saved.hidden?.includes(k) }] : [];
        })
      : COLUMNS;
    return { cols: cols.length ? cols : COLUMNS, groupBy: saved.groupBy ?? "" };
  } catch {
    return fallback;
  }
}

/** Column order/visibility and grouping, remembered in localStorage. */
export function useTablePrefs() {
  const [prefs, setPrefs] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          order: prefs.cols.map((c) => c.k),
          hidden: prefs.cols.filter((c) => !c.show).map((c) => c.k),
          groupBy: prefs.groupBy,
        }),
      );
    } catch {}
  }, [prefs]);

  const moveColumn = (from: number, to: number) =>
    setPrefs((p) => {
      if (to < 0 || to >= p.cols.length || from === to) return p;
      const cols = [...p.cols];
      const [c] = cols.splice(from, 1);
      cols.splice(to, 0, c);
      return { ...p, cols };
    });

  const moveColumnByKey = (from: string, to: string) =>
    moveColumn(prefs.cols.findIndex((c) => c.k === from), prefs.cols.findIndex((c) => c.k === to));

  const toggleColumn = (k: ColumnKey, show: boolean) =>
    setPrefs((p) => {
      if (!show && p.cols.filter((c) => c.show).length === 1) return p; // keep at least one
      return { ...p, cols: p.cols.map((c) => (c.k === k ? { ...c, show } : c)) };
    });

  const setGroupBy = (groupBy: GroupByKey) => setPrefs((p) => ({ ...p, groupBy }));

  return { cols: prefs.cols, groupBy: prefs.groupBy, moveColumn, moveColumnByKey, toggleColumn, setGroupBy };
}
