"use client";

import type { ReactNode } from "react";
import type { Column, Entry, GroupByKey, Role, SortState } from "@/types";
import { useBenchlog } from "@/context/BenchlogProvider";
import { isFlagged, isLive, needsCheck } from "@/lib/readings";
import { cn, mean } from "@/lib/utils";
import { useDragReorder } from "@/hooks/useDragReorder";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export type RowAction = "keep" | "ask" | "redo";

interface Props {
  rows: Entry[];
  cols: Column[];
  role: Role;
  sort: SortState;
  groupBy: GroupByKey;
  emptyMessage: string;
  onSort: (k: Column["k"]) => void;
  onAction: (e: Entry, a: RowAction) => void;
  onReorder: (from: string, to: string) => void;
}

const groupKeys: Record<Exclude<GroupByKey, "">, (e: Entry) => string> = {
  s: (e) => `Sample ${e.s}`,
  tp: (e) => `${e.tp} min`,
  by: (e) => e.by,
};

export function ReadingsTable({ rows, cols, role, sort, groupBy, emptyMessage, onSort, onAction, onReorder }: Props) {
  const { entries } = useBenchlog();
  const drag = useDragReorder(onReorder);
  const visible = cols.filter((c) => c.show);

  function cell(e: Entry, k: Column["k"]): ReactNode {
    switch (k) {
      case "s":
        return `S${e.s}`;
      case "tp":
        return `${e.tp} min`;
      case "v":
        return (
          <span className="num" style={needsCheck(entries, e) ? { color: "var(--warn-ink)", fontWeight: 500 } : undefined}>
            {e.v.toFixed(2)}
          </span>
        );
      case "wl":
      case "t":
        return <span className="num">{e[k]}</span>;
      case "st":
        if (e.st === "replaced") return <span className="muted">Replaced</span>;
        if (e.st === "kept")
          return (
            <span className="tag ok">
              <Icon name="check" />
              Kept
            </span>
          );
        if (e.st === "asked")
          return (
            <span className="tag warn">
              <Icon name="alert" />
              Re-measure asked
            </span>
          );
        if (isFlagged(entries, e))
          return (
            <span className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
              <span className="tag warn">
                <Icon name="alert" />
                Check
              </span>
              <Button size="sm" onClick={() => onAction(e, "keep")}>Keep</Button>
              {role === "teacher" ? (
                <Button size="sm" onClick={() => onAction(e, "ask")}>Ask to re-measure</Button>
              ) : (
                <Button size="sm" onClick={() => onAction(e, "redo")}>Re-measure</Button>
              )}
            </span>
          );
        return <span className="muted">OK</span>;
      default:
        return e[k];
    }
  }

  const row = (e: Entry) => (
    <tr key={e.id} className={cn(needsCheck(entries, e) && "warn", e.st === "replaced" && "old")}>
      {visible.map((c) => (
        <td key={c.k} className={c.r ? "r" : undefined}>
          {cell(e, c.k)}
        </td>
      ))}
    </tr>
  );

  let body: ReactNode;
  if (!rows.length)
    body = (
      <tr>
        <td colSpan={visible.length} className="muted" style={{ padding: 32, textAlign: "center" }}>
          {emptyMessage}
        </td>
      </tr>
    );
  else if (groupBy) {
    const buckets = new Map<string, Entry[]>();
    rows.forEach((e) => {
      const k = groupKeys[groupBy](e);
      buckets.set(k, [...(buckets.get(k) ?? []), e]);
    });
    body = [...buckets.keys()]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .flatMap((k) => {
        const list = buckets.get(k)!;
        const vals = list.filter(isLive).map((e) => e.v);
        return [
          <tr key={`grp-${k}`} className="grp">
            <td colSpan={visible.length}>
              {k}{" "}
              <span className="muted" style={{ fontWeight: 400 }}>
                · {list.length} {list.length === 1 ? "entry" : "entries"}
                {vals.length > 0 && (
                  <>
                    {" "}· mean <span className="num">{mean(vals).toFixed(2)}</span>
                  </>
                )}
              </span>
            </td>
          </tr>,
          ...list.map(row),
        ];
      });
  } else body = rows.map(row);

  return (
    <div className="card scroll">
      <table>
        <thead>
          <tr>
            {visible.map((c) => {
              const active = sort.k === c.k;
              return (
                <th
                  key={c.k}
                  {...drag(c.k)}
                  className={c.r ? "r" : undefined}
                  aria-sort={active ? (sort.d > 0 ? "ascending" : "descending") : "none"}
                >
                  <button type="button" onClick={() => onSort(c.k)}>
                    {c.l}
                    {active && <Icon name={sort.d > 0 ? "up" : "down"} />}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}
