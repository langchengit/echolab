// Demo data source. Replace with calls to your API / database.
import type { Entry, Group, GroupId, User } from "@/types";
import { SAMPLES, TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";

export const GROUPS: Group[] = [
  { id: "A", name: "Group A", members: [["Minglang Chen", "MC"], ["Jamie Lee", "JL"]] },
  { id: "B", name: "Group B", members: [["Priya Shah", "PS"], ["Owen Park", "OP"]] },
  { id: "C", name: "Group C", members: [["Sara Kim", "SK"], ["Leo Martin", "LM"]] },
];

export const DEMO_INSTITUTION = "Demo School";
export const DEMO_ACCOUNT_PASSWORD = "benchlog-demo";
export const DEMO_USERS: User[] = [
  { email: "minglang@school.edu", name: "Minglang Chen", ini: "MC", role: "student", institution: DEMO_INSTITUTION },
  { email: "jamie@school.edu", name: "Jamie Lee", ini: "JL", role: "student", institution: DEMO_INSTITUTION },
  { email: "r.alvarez@school.edu", name: "Ms. Alvarez", ini: "RA", role: "teacher", institution: DEMO_INSTITUTION },
];

interface DemoCourse {
  code: string;
  name: string;
  instructor: string;
  password: readonly string[];
  students: Record<string, { group: GroupId; mark: number }>;
}

export const DEMO_COURSES: DemoCourse[] = [
  {
    code: "CHEM-11B", name: "Chemistry 11B", instructor: "Ms. Alvarez", password: ["C", "Fe", "Au"],
    students: { "minglang@school.edu": { group: "A", mark: 92 }, "jamie@school.edu": { group: "A", mark: 88 } },
  },
  {
    code: "CHEM-12A", name: "Chemistry 12A", instructor: "Ms. Alvarez", password: ["H", "O", "Na"],
    students: { "minglang@school.edu": { group: "B", mark: 86 }, "jamie@school.edu": { group: "B", mark: 94 } },
  },
];

export const GROUP_PASSWORDS: Record<GroupId, readonly string[]> = {
  A: ["H", "He", "Li"],
  B: ["N", "O", "Ne"],
  C: ["Mg", "Al", "Si"],
};

function assignmentKey(code: string, email: string) {
  return `benchlog.assignment:${code}:${email}`;
}

export function assignedGroup(code: string, email: string): GroupId | undefined {
  const fallback = DEMO_COURSES.find((course) => course.code === code)?.students[email]?.group;
  try {
    const saved = localStorage.getItem(assignmentKey(code, email));
    return GROUPS.find((group) => group.id === saved)?.id ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveGroupAssignment(code: string, email: string, group: GroupId) {
  localStorage.setItem(assignmentKey(code, email), group);
}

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

export function checkPassword(symbols: string[], expected: readonly string[]) {
  return symbols.length === expected.length && symbols.every((s, i) => s === expected[i]);
}
