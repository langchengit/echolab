"use client";

import type { Column, ColumnKey } from "@/types";
import { useDragReorder } from "@/hooks/useDragReorder";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

interface Props {
  cols: Column[];
  onToggle: (k: ColumnKey, show: boolean) => void;
  onMove: (from: number, to: number) => void;
  onMoveByKey: (from: string, to: string) => void;
}

export function ColumnsMenu({ cols, onToggle, onMove, onMoveByKey }: Props) {
  const drag = useDragReorder(onMoveByKey);
  return (
    <details className="cols">
      <summary className="btn">
        <Icon name="cols" />
        Columns
      </summary>
      <div className="card colpanel">
        <div className="note" style={{ padding: "4px 6px 6px" }}>
          Drag, or use the arrows, to reorder
        </div>
        <ul>
          {cols.map((c, i) => (
            <li key={c.k} {...drag(c.k)}>
              <span className="grip" aria-hidden="true">⋮⋮</span>
              <label style={{ flex: 1, display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={c.show} onChange={(e) => onToggle(c.k, e.target.checked)} />
                {c.l}
              </label>
              <Button size="sm" aria-label={`Move ${c.l} left`} disabled={i === 0} onClick={() => onMove(i, i - 1)}>
                <Icon name="up" />
              </Button>
              <Button size="sm" aria-label={`Move ${c.l} right`} disabled={i === cols.length - 1} onClick={() => onMove(i, i + 1)}>
                <Icon name="down" />
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
