"use client";

import { useState } from "react";
import { useBenchlog } from "@/context/BenchlogProvider";
import { WAVELENGTH_NM } from "@/lib/config";
import {
  AGGREGATE_LABELS, DIMENSION_LABELS, PRESETS, buildPivot, chartTitle, dimensionsFor, formatValue,
  normalizeConfig, sameConfig, type Aggregate, type ChartConfig, type Dimension, type SeriesDimension,
} from "@/lib/charts";
import { groupOf } from "@/lib/readings";
import { PivotChart } from "@/components/charts/PivotChart";
import { GroupPicker } from "@/components/ui/GroupPicker";
import { Segmented } from "@/components/ui/Segmented";
import { Button } from "@/components/ui/Button";

export default function ChartsPage() {
  const { entries, group } = useBenchlog();
  const [rawCfg, setRawCfg] = useState<ChartConfig>(PRESETS[0].cfg);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const cfg = normalizeConfig(rawCfg, group);
  const dims = dimensionsFor(group);
  const pivot = buildPivot(entries, group, cfg);
  const visible = { ...pivot, series: pivot.series.filter((s) => !hidden.has(`${cfg.series}:${s.key}`)) };
  const title = chartTitle(pivot, cfg);
  const rowsWord = cfg.kind === "line" ? "line" : "colour";

  const update = (patch: Partial<ChartConfig>) => {
    if (patch.series !== undefined || patch.x !== undefined) setHidden(new Set());
    setRawCfg((c) => ({ ...normalizeConfig(c, group), ...patch }));
  };
  const setX = (x: Dimension) => update({ x, series: cfg.series === x ? cfg.x : cfg.series });
  const swap = () => cfg.series !== "none" && update({ x: cfg.series, series: cfg.x });
  const toggle = (key: string) =>
    setHidden((h) => {
      const k = `${cfg.series}:${key}`;
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {group === "ALL" ? "All groups" : groupOf(group).name} · absorbance at {WAVELENGTH_NM} nm
          </div>
          <h1>{title}</h1>
        </div>
        <GroupPicker value={group} withAll />
      </div>

      <div className="charts-layout">
        <aside className="card panel" aria-label="Customize chart">
          <h2>Customize chart</h2>

          <section className="panel-section">
            <span className="section-label">Quick views</span>
            <div className="preset-list">
              {PRESETS.filter((p) => !p.allGroupsOnly || group === "ALL").map((p) => (
                <button key={p.id} type="button" className="preset" aria-pressed={sameConfig(cfg, p.cfg)} onClick={() => { setHidden(new Set()); setRawCfg(p.cfg); }}>
                  <b>{p.label}</b>
                  <small>{p.hint}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="panel-section">
            <span className="section-label">Chart type</span>
            <div className="seg-full">
              <Segmented label="Chart type" value={cfg.kind} onChange={(kind) => update({ kind })} options={[{ value: "line", label: "Line" }, { value: "bar", label: "Bar" }]} />
            </div>
          </section>

          <section className="panel-section">
            <span className="section-label">Layout</span>
            <label className="field">
              <span>Columns <small>· along the bottom</small></span>
              <select value={cfg.x} onChange={(e) => setX(e.target.value as Dimension)}>
                {dims.map((d) => (
                  <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>
                ))}
              </select>
            </label>
            <Button size="sm" className="swap" onClick={swap} disabled={cfg.series === "none"} aria-label="Swap rows and columns">
              ⇅ Swap rows and columns
            </Button>
            <label className="field">
              <span>Rows <small>· one {rowsWord} each</small></span>
              <select value={cfg.series} onChange={(e) => update({ series: e.target.value as SeriesDimension })}>
                <option value="none">None (combine everything)</option>
                {dims.filter((d) => d !== cfg.x).map((d) => (
                  <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>
                ))}
              </select>
            </label>
          </section>

          <section className="panel-section">
            <label className="field">
              <span className="section-label">Value</span>
              <select value={cfg.agg} onChange={(e) => update({ agg: e.target.value as Aggregate })}>
                {(Object.keys(AGGREGATE_LABELS) as Aggregate[]).map((a) => (
                  <option key={a} value={a}>{AGGREGATE_LABELS[a]}</option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={cfg.labels} onChange={(e) => update({ labels: e.target.checked })} />
              Show values on the chart
            </label>
          </section>
        </aside>

        <div className="charts-main">
          <section className="card chart-card" aria-label="Chart">
            {cfg.series !== "none" && (
              <div className="chart-card-head">
                <div className="legend" aria-label="Show or hide rows">
                  {pivot.series.map((s) => (
                    <button key={s.key} type="button" aria-pressed={!hidden.has(`${cfg.series}:${s.key}`)} onClick={() => toggle(s.key)}>
                      <i style={{ background: s.color }} />
                      {s.name}
                    </button>
                  ))}
                </div>
                <span className="note">Click a key to hide it</span>
              </div>
            )}
            <PivotChart pivot={visible} kind={cfg.kind} labels={cfg.labels} label={title} />
          </section>

          <details className="card table-card">
            <summary>Show as a table</summary>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{cfg.series === "none" ? "" : DIMENSION_LABELS[cfg.series]}</th>
                    {pivot.categories.map((c) => (
                      <th key={c.key} className="r">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pivot.series.map((s) => (
                    <tr key={s.key}>
                      <td>{s.name}</td>
                      {s.cells.map((c, i) => (
                        <td key={i} className="r num" style={c?.flag ? { color: "var(--warn-ink)", fontWeight: 500 } : undefined}>
                          {c ? formatValue(c.v, pivot.agg) : "–"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <p className="note" style={{ margin: 0 }}>
            Hover a column to see exact values. Dashed outlines mark flagged readings, more than 40% away from their group’s median at the same timepoint.
          </p>
        </div>
      </div>
    </>
  );
}
