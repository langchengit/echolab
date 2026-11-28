"use client";

// Password made of element symbols, picked from a periodic table.
// The table is one tab stop; arrow keys move between tiles, Enter/Space picks, Backspace removes.
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ELEMENTS, ELEMENT_CODE_LENGTH } from "@/lib/elements";
import { Button } from "@/components/ui/Button";

interface Props {
  value: string[];
  onChange: (v: string[]) => void;
  length?: number;
  label?: string;
  /** True while the "wrong password" shake plays. */
  shaking?: boolean;
  onShakeEnd?: () => void;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
};

export function ElementPassword({ value, onChange, length = ELEMENT_CODE_LENGTH, label = "Password", shaking = false, onShakeEnd }: Props) {
  const [reveal, setReveal] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const byPos = useMemo(() => new Map(ELEMENTS.map((e, i) => [`${e.row},${e.col}`, i])), []);
  const full = value.length >= length;

  function onKey(ev: KeyboardEvent, i: number) {
    if (ev.key === "Backspace") {
      ev.preventDefault();
      onChange(value.slice(0, -1));
      return;
    }
    const dir = ARROWS[ev.key];
    if (!dir) return;
    ev.preventDefault();
    let { row: r, col: c } = ELEMENTS[i];
    for (r += dir[0], c += dir[1]; r >= 1 && r <= 10 && c >= 1 && c <= 18; r += dir[0], c += dir[1]) {
      const j = byPos.get(`${r},${c}`);
      if (j != null) {
        setFocusIdx(j);
        tiles.current[j]?.focus();
        return;
      }
    }
  }

  return (
    <fieldset className="pw-field">
      <legend>{label}</legend>
      <p className="note" style={{ margin: 0 }}>Pick {length} elements, in order.</p>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className={`pw-slots${shaking ? " shake" : ""}`} aria-hidden="true" onAnimationEnd={onShakeEnd}>
          {Array.from({ length }, (_, i) => (
            <span key={i} className={`slot${value[i] ? " filled" : ""}${i === value.length ? " next" : ""}`}>
              {value[i] ? (reveal ? value[i] : "•") : ""}
            </span>
          ))}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Button size="sm" onClick={() => setReveal((r) => !r)} aria-pressed={reveal}>
            {reveal ? "Hide" : "Show"}
          </Button>
          <Button size="sm" onClick={() => onChange(value.slice(0, -1))} disabled={!value.length}>
            Remove last
          </Button>
          <Button size="sm" onClick={() => onChange([])} disabled={!value.length}>
            Clear
          </Button>
        </div>
      </div>
      <p className="note" aria-live="polite" style={{ margin: 0 }}>
        {value.length} of {length} chosen{full ? ". Remove one to change it." : ""}
      </p>

      <div className="scroll">
        <div className="ptable" role="group" aria-label="Periodic table">
          {ELEMENTS.map((e, i) => (
            <button
              key={e.n}
              ref={(el) => {
                tiles.current[i] = el;
              }}
              type="button"
              className="el"
              data-cat={e.cat}
              style={{ gridRow: e.row, gridColumn: e.col }}
              tabIndex={i === focusIdx ? 0 : -1}
              title={`${e.name} (${e.n})`}
              aria-label={`${e.name}, ${e.symbol}`}
              aria-pressed={reveal && value.includes(e.symbol)}
              aria-disabled={full}
              onFocus={() => setFocusIdx(i)}
              onKeyDown={(ev) => onKey(ev, i)}
              onClick={() => !full && !shaking && onChange([...value, e.symbol])}
            >
              <small>{e.n}</small>
              <b>{e.symbol}</b>
            </button>
          ))}
          <span className="el-gap" data-cat="lanthanide" style={{ gridRow: 6, gridColumn: 3 }} aria-hidden="true">57–71</span>
          <span className="el-gap" data-cat="actinide" style={{ gridRow: 7, gridColumn: 3 }} aria-hidden="true">89–103</span>
        </div>
      </div>
    </fieldset>
  );
}
