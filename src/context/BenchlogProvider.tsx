"use client";

// App-wide client state: signed-in user, readings, selected group, toast + undo.
// Swap the in-memory pieces for real API calls when a backend exists.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AddResult, Enrollment, Entry, EntryStatus, GroupSelection, ParsedReading, ToastState, User } from "@/types";
import { SAMPLES, TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";
import { isFlagged, isLive, nextTimepoint } from "@/lib/readings";
import { nowTime } from "@/lib/utils";
import { assignedGroup, buildSampleEntries, checkPassword, DEMO_COURSES, GROUP_PASSWORDS } from "@/services/sampleData";

interface BenchlogContextValue {
  user: User | null;
  signIn: (user: User) => void;
  signOut: () => void;
  enrollments: Enrollment[];
  activeCode: string | null;
  openCourse: (code: string) => void;
  addCourse: (code: string, password: string[]) => string | undefined;
  joinGroup: (password: string[]) => string | undefined;
  entries: Entry[];
  group: GroupSelection;
  setGroup: (g: GroupSelection) => void;
  addReading: (p: ParsedReading) => AddResult;
  setStatus: (id: number, st: EntryStatus) => void;
  toast: ToastState | null;
  showToast: (msg: string, canUndo?: boolean) => void;
  hideToast: () => void;
  undoLast: () => void;
}

const BenchlogContext = createContext<BenchlogContextValue | null>(null);
const storageKey = (user: User) => `benchlog.enrollments:${user.institution}:${user.email}`;

export function BenchlogProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [courseEntries, setCourseEntries] = useState<Record<string, Entry[]>>(() => ({
    "CHEM-11B": buildSampleEntries(),
    "CHEM-12A": [],
  }));
  const entries = activeCode ? courseEntries[activeCode] ?? [] : [];
  const setEntries = useCallback((update: (entries: Entry[]) => Entry[]) => {
    if (activeCode) setCourseEntries((previous) => ({ ...previous, [activeCode]: update(previous[activeCode] ?? []) }));
  }, [activeCode]);
  const [group, setGroup] = useState<GroupSelection>("A");
  const [toast, setToast] = useState<ToastState | null>(null);
  const undoStack = useRef<{ id: number; replaced?: number }[]>([]);
  const nextId = useRef(courseEntries["CHEM-11B"].length + 1);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = useCallback((msg: string, canUndo = false) => setToast({ msg, canUndo }), []);
  const hideToast = useCallback(() => setToast(null), []);

  const signIn = useCallback((u: User) => {
    try {
      const saved: Enrollment[] = JSON.parse(localStorage.getItem(storageKey(u)) ?? "[]");
      setEnrollments(saved.map(({ code, group }) => ({
        code,
        group: group === assignedGroup(code, u.email) ? group : undefined,
      })));
    } catch {
      setEnrollments([]);
    }
    setUser(u);
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    setActiveCode(null);
    setEnrollments([]);
    setToast(null);
    undoStack.current = [];
  }, []);

  function saveEnrollments(updated: Enrollment[]) {
    if (!user) return;
    try {
      localStorage.setItem(storageKey(user), JSON.stringify(updated));
    } catch {
      showToast("Class changes could not be saved in this browser.");
    }
    setEnrollments(updated);
  }

  function openCourse(code: string) {
    const enrollment = enrollments.find((enrollment) => enrollment.code === code);
    if (!enrollment) return;
    setActiveCode(code);
    setGroup(enrollment.group ?? "A");
    setToast(null);
    undoStack.current = [];
  }

  function addCourse(code: string, password: string[]) {
    if (!user) return "Sign in first.";
    const course = DEMO_COURSES.find((course) => course.code === code.trim().toUpperCase());
    if (!course) return "Check the course code your instructor gave you.";
    if (enrollments.some((enrollment) => enrollment.code === course.code)) return "You already added this class.";
    if (!checkPassword(password, course.password)) return "Check the class password and try again.";
    saveEnrollments([...enrollments, { code: course.code }]);
  }

  function joinGroup(password: string[]) {
    if (!user || !activeCode) return "Open a class first.";
    const assigned = assignedGroup(activeCode, user.email);
    if (!assigned) return "Your instructor has not assigned you a group yet.";
    if (!checkPassword(password, GROUP_PASSWORDS[assigned])) return "Check your assigned group's password and try again.";
    saveEnrollments(enrollments.map((enrollment) => enrollment.code === activeCode ? { ...enrollment, group: assigned } : enrollment));
    setGroup(assigned);
  }

  const addReading = useCallback(
    (p: ParsedReading): AddResult => {
      if (!user) return { error: "Sign in first." };
      const g = group === "ALL" ? "A" : group;
      const tp = p.tp ?? nextTimepoint(entries, g);
      if (!TIMEPOINTS.includes(tp)) return { error: `There is no ${tp}-minute timepoint. Use ${TIMEPOINTS.join(", ")}.` };
      if (p.v == null) return { error: "I didn’t catch a number. Try “Sample 6, 0.47”." };
      if (p.v < 0 || p.v > 4) return { error: "Absorbance should be between 0 and 4." };
      if (p.s == null) return { needsSample: { tp, v: p.v } };
      if (!SAMPLES.includes(p.s)) return { error: `This run has samples 1 to ${SAMPLES.length}.` };

      const prev = entries.find((e) => e.g === g && e.s === p.s && e.tp === tp && isLive(e));
      const entry: Entry = {
        id: nextId.current++, g, s: p.s, tp, v: p.v, wl: WAVELENGTH_NM,
        by: user.ini, src: "Voice", t: nowTime(), st: "",
      };
      const next = [...entries.map((e) => (e === prev ? { ...e, st: "replaced" as const } : e)), entry];
      setEntries(() => next);
      undoStack.current.push({ id: entry.id, replaced: prev?.id });
      showToast(
        `Saved S${entry.s} · ${tp} min · ${entry.v.toFixed(2)}${prev ? " (replaced earlier reading)" : ""}${
          isFlagged(next, entry) ? " · looks unusual" : ""
        }`,
        true,
      );
      return { ok: true };
    },
    [user, group, entries, setEntries, showToast],
  );

  const setStatus = useCallback((id: number, st: EntryStatus) => {
    setEntries((es) => es.map((e) => (e.id === id ? { ...e, st } : e)));
  }, [setEntries]);

  const undoLast = useCallback(() => {
    const u = undoStack.current.pop();
    if (!u) return;
    setEntries((es) =>
      es.filter((e) => e.id !== u.id).map((e) => (e.id === u.replaced ? { ...e, st: "" as const } : e)),
    );
    showToast("Entry removed");
  }, [setEntries, showToast]);

  const value = { user, signIn, signOut, enrollments, activeCode, openCourse, addCourse, joinGroup, entries, group, setGroup, addReading, setStatus, toast, showToast, hideToast, undoLast };

  return <BenchlogContext.Provider value={value}>{children}</BenchlogContext.Provider>;
}

export function useBenchlog() {
  const ctx = useContext(BenchlogContext);
  if (!ctx) throw new Error("useBenchlog must be used inside <BenchlogProvider>");
  return ctx;
}

/** For pages under the signed-in (app) layout, which guarantees a user. */
export function useCurrentUser() {
  const { user } = useBenchlog();
  if (!user) throw new Error("No signed-in user");
  return user;
}
