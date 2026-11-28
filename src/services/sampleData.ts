// Demo data source. Replace with calls to your API / database.
import type { Group, GroupId } from "../types";

export const GROUPS: Group[] = [
  { id: "A", name: "Group A", members: [["Minglang Chen", "MC"], ["Jamie Lee", "JL"]] },
  { id: "B", name: "Group B", members: [["Priya Shah", "PS"], ["Owen Park", "OP"]] },
  { id: "C", name: "Group C", members: [["Sara Kim", "SK"], ["Leo Martin", "LM"]] },
];

export const DEMO_STUDENTS = [
  { email: "minglang@school.edu", name: "Minglang Chen" },
  { email: "jamie@school.edu", name: "Jamie Lee" },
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

export function checkPassword(symbols: string[], expected: readonly string[]) {
  return symbols.length === expected.length && symbols.every((s, i) => s === expected[i]);
}
