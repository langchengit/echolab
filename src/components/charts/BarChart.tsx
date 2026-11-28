import type { Series } from "@/types";
import { Icon } from "@/components/ui/Icon";

/** One horizontal bar per series at a single timepoint. */
export function BarChart({ series, tp }: { series: Series[]; tp: number }) {
  const rows = series.map((s) => ({ s, p: s.pts.find((x) => x.tp === tp) }));
  const max = Math.max(0.1, ...rows.map((r) => r.p?.v ?? 0));
  return (
    <div className="bars">
      {rows.map(({ s, p }) => (
        <div className="bar" key={s.key}>
          <span>
            {s.name}
            {p?.flag && (
              <>
                {" "}
                <span className="tag warn">
                  <Icon name="alert" />
                  Check
                </span>
              </>
            )}
          </span>
          <div className="track">
            {p && <div className={`fill${p.flag ? " warn" : ""}`} style={{ width: `${((p.v / max) * 100).toFixed(1)}%` }} />}
          </div>
          <span className="num" style={{ textAlign: "right" }}>
            {p ? p.v.toFixed(2) : <span className="muted" style={{ fontFamily: "var(--font-inter)" }}>Not yet</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
