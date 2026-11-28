"use client";

import type { GroupSelection } from "@/types";
import { useBenchlog } from "@/context/BenchlogProvider";
import { GROUPS } from "@/services/sampleData";

/** Teacher-only group switcher. Renders nothing for students. */
export function GroupPicker({ withAll = false, value }: { withAll?: boolean; value: GroupSelection }) {
  const { user, setGroup } = useBenchlog();
  if (user?.role !== "teacher") return null;
  return (
    <label className="field inline">
      Group
      <select value={value} onChange={(e) => setGroup(e.target.value as GroupSelection)}>
        {GROUPS.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
        {withAll && <option value="ALL">All groups (averages)</option>}
      </select>
    </label>
  );
}
