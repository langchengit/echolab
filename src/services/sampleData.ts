// Demo data source. Replace with calls to your API / database.
import type { Entry, Group, Role, User } from "@/types";
import { SAMPLES, TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";

export const GROUPS: Group[] = [
  { id: "A", name: "Group A", members: [["Minglang Chen", "MC"], ["Jamie Lee", "JL"]] },
  { id: "B", name: "Group B", members: [["Priya Shah", "PS"], ["Owen Park", "OP"]] },
  { id: "C", name: "Group C", members: [["Sara Kim", "SK"], ["Leo Martin", "LM"]] },
];

export const DEMO_USERS: Record<Role, User> = {
  student: { email: "minglang@school.edu", name: "Minglang Chen", ini: "MC", role: "student", group: "A" },
  teacher: { email: "r.alvarez@school.edu", name: "Ms. Alvarez", ini: "RA", role: "teacher" },
};

const BASE: Record<string, number[]> = {
  A: [0.38, 0.41, 0.42, 0.51, 0.92, 0.47],
  B: [0.35, 0.4, 0.44, 0.49, 0.53, 0.58],
  C: [0.4, 0.39, 0.46, 0.5, 0.55, 0.12],
};
const DONE: Record<string, number[]> = { A: [6, 6, 2], B: [6, 6, 6], C: [6, 3, 0] };

export function buildSampleEntries(): Entry[] {
  const entries: Entry[] = [];
  let id = 1;
  for (const g of GROUPS) {
    TIMEPOINTS.forEach((tp, ti) => {
      for (let i = 0; i < DONE[g.id][ti] && i < SAMPLES.length; i++) {
        const v = +(BASE[g.id][i] * [1, 1.18, 1.31][ti] + (((i * 7 + ti * 3) % 5) - 2) * 0.006).toFixed(2);
        entries.push({
          id: id++,
          g: g.id,
          s: i + 1,
          tp,
          v,
          wl: WAVELENGTH_NM,
          by: g.members[(i + ti) % 2][1],
          src: i % 3 === 1 ? "Instrument" : "Voice",
          t: `10:${String(31 + tp + i).padStart(2, "0")}`,
          st: "",
        });
      }
    });
  }
  return entries;
}

/** Demo-only password check. Replace with a request to your sign-in endpoint. */
export const DEMO_PASSWORD = ["C", "Fe", "Au"];
export function checkPassword(symbols: string[]) {
  return symbols.length === DEMO_PASSWORD.length && symbols.every((s, i) => s === DEMO_PASSWORD[i]);
}
