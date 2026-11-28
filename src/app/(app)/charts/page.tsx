"use client";

import { useState } from "react";
import { useBenchlog, useCurrentUser } from "@/context/BenchlogProvider";
import { TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";
import { buildSeries, chartTitle } from "@/lib/charts";
import { groupOf } from "@/lib/readings";
import { LineChart } from "@/components/charts/LineChart";
import { BarChart } from "@/components/charts/BarChart";
import { GroupPicker } from "@/components/ui/GroupPicker";
import { Segmented } from "@/components/ui/Segmented";

export default function ChartsPage() {
  const user = useCurrentUser();
  const { entries, group: selected } = useBenchlog();
  const group = user.role === "teacher" ? selected : user.group!;
  const [mode, setMode] = useState<"time" | "bar">("time");
  const [tp, setTp] = useState(TIMEPOINTS[0]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const series = buildSeries(entries, group);
  const title = chartTitle(series, mode, tp);
  const toggle = (k: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="muted">
            {group === "ALL" ? "All groups" : groupOf(group).name} · absorbance at {WAVELENGTH_NM} nm
          </div>
          <h1>{title}</h1>
        </div>
        <GroupPicker value={group} withAll />
      </div>

      <div className="row">
        <Segmented
          label="Chart type"
          value={mode}
          onChange={setMode}
          options={[
            { value: "time", label: "Over time" },
            { value: "bar", label: group === "ALL" ? "By group" : "By sample" },
          ]}
        />
        {mode === "bar" && <Segmented label="Timepoint" value={tp} onChange={setTp} options={TIMEPOINTS.map((t) => ({ value: t, label: `${t} min` }))} />}
      </div>

      <div className="card" style={{ padding: "16px 18px" }}>
        {mode === "time" ? (
          <>
            <div className="legend" aria-label="Show or hide series">
              {series.map((s) => (
                <button key={s.key} type="button" aria-pressed={!hidden.has(s.key)} onClick={() => toggle(s.key)}>
                  <i style={{ background: s.color }} />
                  {s.name}
                </button>
              ))}
            </div>
            <LineChart series={series.filter((s) => !hidden.has(s.key))} label={title} />
          </>
        ) : (
          <BarChart series={series} tp={tp} />
        )}
      </div>

      <details className="card" style={{ padding: "12px 18px" }}>
        <summary style={{ cursor: "pointer", minHeight: 32, display: "flex", alignItems: "center" }}>Show as a table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{group === "ALL" ? "Group" : "Sample"}</th>
                {TIMEPOINTS.map((t) => (
                  <th key={t} className="r">{t} min</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.key}>
                  <td>{s.name}</td>
                  {TIMEPOINTS.map((t) => {
                    const p = s.pts.find((x) => x.tp === t);
                    return (
                      <td key={t} className="r num">
                        {p ? p.v.toFixed(2) : "–"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="note">Flagged readings sit more than 40% away from their group’s median at the same timepoint.</p>
    </>
  );
}
