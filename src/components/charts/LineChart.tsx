"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Series } from "@/types";
import { TIMEPOINTS } from "@/lib/config";

const R = 16, T = 12, B = 30;
const leftPad = (w: number) => (w < 520 ? 36 : 44);

/** Absorbance over time, one line per series, with hover/keyboard tooltip. */
export function LineChart({ series, label }: { series: Series[]; label: string }) {
  const fig = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(-1);

  useEffect(() => {
    const el = fig.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w: W, h: H } = size;
  const narrow = W < 520, L = leftPad(W);
  const all = series.flatMap((s) => s.pts.map((p) => p.v));
  const raw = Math.max(0.5, Math.max(0, ...all) * 1.1);
  const step = [0.1, 0.2, 0.25, 0.5, 1].find((st) => raw / st <= 5) ?? 1;
  const ymax = Math.ceil(raw / step) * step;
  const x = (i: number) => L + ((W - L - R) * i) / (TIMEPOINTS.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / ymax);
  const xi = (tp: number) => x(TIMEPOINTS.indexOf(tp));
  const ticks = Array.from({ length: Math.round(ymax / step) + 1 }, (_, i) => +(i * step).toFixed(2));

  useLayoutEffect(() => {
    const t = tip.current;
    if (!t || hover < 0) return;
    const tx = x(hover), tw = t.offsetWidth;
    let left = tx + 12;
    if (left + tw > W) left = tx - 12 - tw;
    t.style.left = `${Math.max(0, left)}px`;
  });

  const pick = (ev: PointerEvent) => {
    const r = fig.current!.getBoundingClientRect();
    const l = leftPad(r.width);
    const i = Math.round((ev.clientX - r.left - l) / ((r.width - l - R) / (TIMEPOINTS.length - 1)));
    setHover(Math.max(0, Math.min(TIMEPOINTS.length - 1, i)));
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    setHover((h) => Math.max(0, Math.min(TIMEPOINTS.length - 1, h < 0 ? 0 : h + (ev.key === "ArrowRight" ? 1 : -1))));
  };

  const tipRows =
    hover >= 0
      ? series
          .flatMap((s) => {
            const p = s.pts.find((q) => q.tp === TIMEPOINTS[hover]);
            return p ? [{ s, p }] : [];
          })
          .sort((a, b) => b.p.v - a.p.v)
      : [];

  return (
    <div
      className="fig"
      ref={fig}
      tabIndex={0}
      role="img"
      aria-label={`${label}. Use left and right arrow keys to read each timepoint.`}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={() => setHover(-1)}
      onKeyDown={onKey}
      onBlur={() => setHover(-1)}
    >
      <svg>
        {W > 0 && (
          <>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)" style={{ fontFamily: "var(--font-jetbrains)" }}>
                  {t.toFixed(narrow ? 1 : 2)}
                </text>
              </g>
            ))}
            {TIMEPOINTS.map((tp, i) => (
              <text key={tp} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === TIMEPOINTS.length - 1 ? "end" : "middle"} fontSize={12} fill="var(--muted)">
                {tp} min
              </text>
            ))}
            {hover >= 0 && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--muted)" strokeDasharray="3 3" />}
            {series.map((s) => (
              <g key={s.key}>
                <path d={s.pts.map((p, i) => `${i ? "L" : "M"}${xi(p.tp)} ${y(p.v)}`).join("")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
                {s.pts.map((p) => (
                  <circle key={p.tp} cx={xi(p.tp)} cy={y(p.v)} r={p.flag ? 5 : 4} fill={p.flag ? "var(--card)" : s.color} stroke={p.flag ? s.color : "var(--card)"} strokeWidth={2} />
                ))}
              </g>
            ))}
            {!series.length && (
              <text x={W / 2} y={H / 2} textAnchor="middle" fill="var(--muted)" fontSize={14}>
                Turn on a series above to see it
              </text>
            )}
          </>
        )}
      </svg>
      {hover >= 0 && series.length > 0 && (
        <div className="tip" ref={tip} style={{ display: "block", top: 8 }}>
          <div style={{ fontWeight: 500, marginBottom: 6 }}>{TIMEPOINTS[hover]} min</div>
          {tipRows.length ? (
            tipRows.map(({ s, p }) => (
              <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <i style={{ width: 10, height: 3, borderRadius: 2, background: s.color }} />
                  {s.name}
                  {p.flag && <span style={{ color: "var(--warn-ink)" }}>check</span>}
                </span>
                <span className="num">{p.v.toFixed(2)}</span>
              </div>
            ))
          ) : (
            <span className="muted">Not logged yet</span>
          )}
        </div>
      )}
    </div>
  );
}
