"use client";

// One SVG chart for any pivot: lines with data points, or grouped bars.
// Hover / tap a column, or focus the chart and use ← →, to read every value in it.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatValue, type ChartKind, type Pivot } from "@/lib/charts";

const R = 16, T = 30, B = 34;
const leftPad = (w: number) => (w < 520 ? 40 : 52);
const halo = { paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3, strokeLinejoin: "round" } as const;

function niceStep(raw: number) {
  const scale = Math.max(1, 10 ** Math.floor(Math.log10(raw / 100)));
  return ([0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100].find((step) => raw / scale / step <= 6) ?? 100) * scale;
}

interface Props {
  pivot: Pivot;
  kind: ChartKind;
  labels: boolean;
  label: string;
}

export function PivotChart({ pivot, kind, labels, label }: Props) {
  const fig = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(-1);

  // Measure before first paint so the chart never flashes empty, then follow resizes.
  useLayoutEffect(() => {
    const el = fig.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { categories: cats, series, agg } = pivot;
  const n = Math.max(cats.length, 1);
  const { w: W, h: H } = size;
  const L = leftPad(W);
  const values = series.flatMap((s) => s.cells.flatMap((c) => (c ? [c.v] : [])));
  const min = values.reduce((lowest, value) => Math.min(lowest, value), 0);
  const max = values.reduce((highest, value) => Math.max(highest, value), 0);
  const raw = Math.max(agg === "count" ? 2 : 0.5, Math.max(-min, max) * 1.12);
  const step = niceStep(raw);
  const ymin = Math.floor(min / step) * step;
  const ymax = max === 0 && min < 0 ? 0 : Math.ceil(Math.max(agg === "count" ? 2 : 0.5, max * 1.12) / step) * step;
  const decimals = step >= 1 ? 0 : [0.1, 0.2, 0.5].includes(step) ? 1 : 2;
  const band = (W - L - R) / n;
  const cx = (i: number) => L + band * (i + 0.5);
  const y = (v: number) => T + (H - T - B) * ((ymax - v) / (ymax - ymin));
  const ticks = Array.from({ length: Math.round((ymax - ymin) / step) + 1 }, (_, i) => +(ymin + i * step).toFixed(4));
  const hov = hover >= cats.length ? -1 : hover;

  // grouped bars
  const groupW = band * (series.length > 1 ? 0.8 : 0.56);
  const barW = Math.min(groupW / Math.max(series.length, 1), 64);
  const barX = (i: number, j: number) => cx(i) - (barW * series.length) / 2 + j * barW;
  const barLabels = labels && barW >= 24;

  // Line value labels sit to the right of each point; in each column they are
  // pushed apart so close points never print on top of each other.
  const LABEL_GAP = 13;
  const lineLabels =
    kind === "line" && labels && W > 0
      ? cats.flatMap((_, i) => {
          const col = series
            .flatMap((s) => {
              const c = s.cells[i];
              return c ? [{ key: `${s.key}-${i}`, i, c, color: s.color, py: y(c.v) }] : [];
            })
            .sort((a, b) => a.py - b.py);
          let prev = -Infinity;
          const placed = col.map((p) => {
            const ly = Math.max(p.py, prev + LABEL_GAP);
            prev = ly;
            return { ...p, ly };
          });
          const overflow = placed.length ? placed.at(-1)!.ly - (H - B - 6) : 0;
          return overflow > 0 ? placed.map((p) => ({ ...p, ly: p.ly - overflow })) : placed;
        })
      : [];

  useLayoutEffect(() => {
    const t = tip.current;
    if (!t || hov < 0) return;
    const tx = cx(hov) + (kind === "bar" ? groupW / 2 : 0);
    const tw = t.offsetWidth;
    let left = tx + 12;
    if (left + tw > W) left = cx(hov) - (kind === "bar" ? groupW / 2 : 0) - 12 - tw;
    t.style.left = `${Math.max(0, left)}px`;
  });

  const pick = (ev: PointerEvent) => {
    const r = fig.current!.getBoundingClientRect();
    const l = leftPad(r.width);
    const i = Math.floor((ev.clientX - r.left - l) / ((r.width - l - R) / n));
    setHover(i < 0 || i >= cats.length ? -1 : i);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    setHover((h) => Math.max(0, Math.min(cats.length - 1, h < 0 ? 0 : h + (ev.key === "ArrowRight" ? 1 : -1))));
  };

  const tipRows =
    hov >= 0
      ? series.flatMap((s) => (s.cells[hov] ? [{ s, c: s.cells[hov]! }] : [])).sort((a, b) => b.c.v - a.c.v)
      : [];

  return (
    <div
      className="fig"
      ref={fig}
      tabIndex={0}
      role="img"
      aria-label={`${label}. Use left and right arrow keys to read each column.`}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={() => setHover(-1)}
      onKeyDown={onKey}
      onBlur={() => setHover(-1)}
    >
      <svg>
        {W > 0 && (
          <>
            <text x={L} y={12} fontSize={12} fill="var(--muted)">
              {pivot.yLabel}
            </text>
            {hov >= 0 && <rect x={L + band * hov} y={T} width={band} height={H - T - B} fill="var(--accent-soft)" />}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : "2 3"} />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)" style={{ fontFamily: "var(--font-jetbrains)" }}>
                  {t.toFixed(decimals)}
                </text>
              </g>
            ))}
            <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted)" />
            {cats.map((c, i) => (
              <text key={c.key} x={cx(i)} y={H - 10} textAnchor="middle" fontSize={12} fontWeight={i === hov ? 600 : 400} fill={i === hov ? "var(--ink)" : "var(--muted)"}>
                {c.label}
              </text>
            ))}

            {kind === "bar"
              ? series.map((s, j) =>
                  s.cells.map((c, i) =>
                    c ? (
                      <g key={`${s.key}-${i}`}>
                        <rect
                          x={barX(i, j) + 1.5}
                          y={Math.min(y(c.v), y(0))}
                          width={Math.max(barW - 3, 1)}
                          height={Math.max(Math.abs(y(0) - y(c.v)), 1)}
                          fill={s.color}
                          opacity={hov < 0 || hov === i ? 1 : 0.55}
                          stroke={c.flag ? "var(--warn-ink)" : "none"}
                          strokeWidth={c.flag ? 2 : 0}
                          strokeDasharray={c.flag ? "4 2" : undefined}
                        />
                        {(barLabels || c.flag) && (
                          <text x={barX(i, j) + barW / 2} y={y(c.v) - 6} textAnchor="middle" fontSize={11} fontWeight={c.flag ? 600 : 500} fill={c.flag ? "var(--warn-ink)" : "var(--ink)"} style={{ fontFamily: "var(--font-jetbrains)", ...halo }}>
                            {barLabels ? formatValue(c.v, agg) : "!"}
                          </text>
                        )}
                      </g>
                    ) : null,
                  ),
                )
              : series.map((s) => {
                  let d = "";
                  let pen = false;
                  s.cells.forEach((c, i) => {
                    if (!c) return void (pen = false);
                    d += `${pen ? "L" : "M"}${cx(i)} ${y(c.v)}`;
                    pen = true;
                  });
                  const pts = s.cells.flatMap((c, i) => (c ? [{ c, i }] : []));
                  const area =
                    series.length === 1 && pts.length > 1
                      ? `${d}L${cx(pts.at(-1)!.i)} ${y(0)}L${cx(pts[0].i)} ${y(0)}Z`
                      : null;
                  return (
                    <g key={s.key}>
                      {area && <path d={area} fill={s.color} opacity={0.1} />}
                      <path d={d} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" />
                      {pts.map(({ c, i }) => (
                        <g key={i}>
                          {c.flag && <circle cx={cx(i)} cy={y(c.v)} r={9} fill="none" stroke="var(--warn-ink)" strokeWidth={2} strokeDasharray="3 2" />}
                          <circle cx={cx(i)} cy={y(c.v)} r={i === hov ? 6.5 : 5} fill={s.color} stroke="var(--card)" strokeWidth={2} />
                        </g>
                      ))}
                    </g>
                  );
                })}

            {lineLabels.map((p) => (
              <g key={p.key}>
                <rect x={cx(p.i) + 10} y={p.ly - 3} width={6} height={6} fill={p.color} />
                <text x={cx(p.i) + 19} y={p.ly + 4} fontSize={11} fontWeight={p.c.flag ? 600 : 500} fill={p.c.flag ? "var(--warn-ink)" : "var(--ink)"} style={{ fontFamily: "var(--font-jetbrains)", ...halo }}>
                  {formatValue(p.c.v, agg)}
                </text>
              </g>
            ))}

            {!values.length && (
              <text x={(L + W - R) / 2} y={(T + H - B) / 2} textAnchor="middle" fill="var(--muted)" fontSize={14}>
                {series.length ? "Nothing logged for this view yet" : "Turn on a row above to see it"}
              </text>
            )}
          </>
        )}
      </svg>
      {hov >= 0 && (
        <div className="tip" ref={tip} style={{ display: "block", top: 8 }}>
          <div style={{ fontWeight: 500, marginBottom: 6 }}>{cats[hov].label}</div>
          {tipRows.length ? (
            tipRows.map(({ s, c }) => (
              <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <i style={{ width: 10, height: 10, background: s.color }} />
                  {s.name}
                  {c.flag && <span style={{ color: "var(--warn-ink)" }}>check</span>}
                </span>
                <span className="num">
                  {formatValue(c.v, agg)}
                  {agg !== "count" && c.n > 1 && <span className="muted"> ({c.n})</span>}
                </span>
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
