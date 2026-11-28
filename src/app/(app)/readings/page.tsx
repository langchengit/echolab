"use client";

import { useRef, useState } from "react";
import type { Entry, GroupByKey, SortState } from "@/types";
import { useBenchlog, useCurrentUser } from "@/context/BenchlogProvider";
import { groupOf, needsCheck, nextTimepoint, toCsv, visibleRows } from "@/lib/readings";
import { useTablePrefs } from "@/hooks/useTablePrefs";
import { AddReadingForm } from "@/components/readings/AddReadingForm";
import { ColumnsMenu } from "@/components/readings/ColumnsMenu";
import { ReadingsTable, type RowAction } from "@/components/readings/ReadingsTable";
import { VoiceReadings } from "@/components/readings/VoiceReadings";
import { GroupPicker } from "@/components/ui/GroupPicker";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { assignedGroup, DEMO_COURSES, DEMO_STUDENTS } from "@/services/sampleData";

export default function ReadingsPage() {
  const user = useCurrentUser();
  const { activeCode, entries, group, setStatus, showToast } = useBenchlog();
  const g = group === "ALL" ? "A" : group;
  const prefs = useTablePrefs();
  const [sort, setSort] = useState<SortState>({ k: "t", d: -1 });
  const [query, setQuery] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [say, setSay] = useState("");
  const sayRef = useRef<HTMLInputElement>(null);

  const rows = visibleRows(entries, { group: g, query, flaggedOnly, sort });
  const toCheck = entries.filter((e) => e.g === g && needsCheck(entries, e)).length;
  const course = DEMO_COURSES.find((course) => course.code === activeCode);
  const teammates = course ? DEMO_STUDENTS.filter((account) =>
    account.email !== user.email && assignedGroup(course.code, account.email) === g
  ).map((account) => account.name) : [];

  function onAction(e: Entry, a: RowAction) {
    if (a === "keep") {
      setStatus(e.id, "kept");
      showToast(`Kept S${e.s} · ${e.v.toFixed(2)}`);
    } else if (a === "ask") {
      setStatus(e.id, "asked");
      showToast(`Asked ${groupOf(e.g).name} to re-measure S${e.s}`);
    } else {
      setSay(`Sample ${e.s} at ${e.tp} min, `);
      sayRef.current?.focus();
    }
  }

  function copyCsv() {
    navigator.clipboard.writeText(toCsv(rows, prefs.cols)).then(
      () => showToast(`Copied ${rows.length} rows as CSV`),
      () => showToast("Copying isn’t allowed here. Open the page on its own to copy."),
    );
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Readings</h1>
          <div className="muted">
            {groupOf(g).name} · next up: {nextTimepoint(entries, g)}-minute timepoint
            {toCheck > 0 && <span style={{ color: "var(--warn-ink)" }}> · {toCheck} to check</span>}
          </div>
          {user.role === "student" && teammates.length > 0 && <p className="muted">Assigned teammates · {teammates.join(", ")}</p>}
        </div>
        <GroupPicker value={g} />
      </div>

      {user.role === "student" && <AddReadingForm group={g} text={say} onTextChange={setSay} inputRef={sayRef} />}

      {activeCode && <VoiceReadings key={`${activeCode}:${g}`} course={activeCode} group={g} />}
      {entries.some((entry) => entry.g === g) && <>
        <div className="row">
          <input type="text" className="grow" placeholder="Search sample, person or value" aria-label="Search readings" value={query} onChange={(e) => setQuery(e.target.value)} />
          <label className="field inline">
            Group by
            <select value={prefs.groupBy} onChange={(e) => prefs.setGroupBy(e.target.value as GroupByKey)}>
              <option value="">None</option>
              <option value="s">Sample</option>
              <option value="tp">Timepoint</option>
              <option value="by">Person</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
            Needs a check
          </label>
          <ColumnsMenu cols={prefs.cols} onToggle={prefs.toggleColumn} onMove={prefs.moveColumn} onMoveByKey={prefs.moveColumnByKey} />
          <Button onClick={copyCsv}>
            <Icon name="copy" />
            Copy CSV
          </Button>
        </div>

        <ReadingsTable
          rows={rows}
          cols={prefs.cols}
          role={user.role}
          sort={sort}
          groupBy={prefs.groupBy}
          emptyMessage={query || flaggedOnly ? "No readings match. Clear the search or filter." : "No readings yet. Say “Sample 1, 0.40” to add the first one."}
          onSort={(k) => setSort((s) => (s.k === k ? { k, d: s.d === 1 ? -1 : 1 } : { k, d: k === "v" ? -1 : 1 }))}
          onAction={onAction}
          onReorder={prefs.moveColumnByKey}
        />
        <p className="note">Drag column headers to rearrange them. Every edit keeps the earlier value in history.</p>
      </>}
    </>
  );
}
