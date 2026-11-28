"use client";

// App-wide client state: signed-in user, readings, selected group, toast + undo.
// Swap the in-memory pieces for real API calls when a backend exists.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { AddResult, Enrollment, Entry, EntryStatus, GroupSelection, ParsedReading, ToastState, User } from "@/types";
import { SAMPLES, TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";
import { isFlagged, isLive, nextTimepoint } from "@/lib/readings";
import { nowTime } from "@/lib/utils";
import { assignedGroup, buildSampleEntries, checkPassword, DEMO_COURSES, GROUP_PASSWORDS } from "@/services/sampleData";

interface BenchlogContextValue {
  user: User;
  enrollmentReady: boolean;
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
const EMPTY_ENTRIES: Entry[] = [];
const storageKey = (user: User) => `benchlog.enrollments:${user.institution}:${user.email}`;
const enrollmentEvent = "benchlog:enrollments";

function subscribeToEnrollments(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(enrollmentEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(enrollmentEvent, callback);
  };
}

export function BenchlogProvider({ children, user }: { children: ReactNode; user: User }) {
  const key = storageKey(user);
  const saved = useSyncExternalStore(subscribeToEnrollments, () => {
    try {
      return localStorage.getItem(key) ?? "[]";
    } catch {
      return "[]";
    }
  }, () => null);
  const [unsaved, setUnsaved] = useState<Enrollment[] | null>(null);
  const enrollments = useMemo(() => {
    try {
      const stored: Enrollment[] = unsaved ?? JSON.parse(saved ?? "[]");
      return stored.map(({ code, group }) => ({
        code,
        group: group === (assignedGroup(code, user.email) ?? user.defaultGroup) ? group : undefined,
      }));
    } catch {
      return [];
    }
  }, [saved, unsaved, user.email, user.defaultGroup]);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [courseEntries, setCourseEntries] = useState<Record<string, Entry[]>>(() => ({
    "CHEM-11B": buildSampleEntries(),
    "CHEM-12A": [],
  }));
  const entries = (activeCode ? courseEntries[activeCode] : undefined) ?? EMPTY_ENTRIES;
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

  function saveEnrollments(updated: Enrollment[]) {
    try {
      localStorage.setItem(key, JSON.stringify(updated));
      setUnsaved(null);
      window.dispatchEvent(new Event(enrollmentEvent));
    } catch {
      setUnsaved(updated);
      showToast("Class changes could not be saved in this browser.");
    }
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
    const course = DEMO_COURSES.find((course) => course.code === code.trim().toUpperCase());
    if (!course) return "Check the course code your instructor gave you.";
    if (enrollments.some((enrollment) => enrollment.code === course.code)) return "You already added this class.";
    if (!checkPassword(password, course.password)) return "Check the class password and try again.";
    saveEnrollments([...enrollments, { code: course.code }]);
  }

  function joinGroup(password: string[]) {
    if (!activeCode) return "Open a class first.";
    const assigned = assignedGroup(activeCode, user.email) ?? user.defaultGroup;
    if (!assigned) return "Your instructor has not assigned you a group yet.";
    if (!checkPassword(password, GROUP_PASSWORDS[assigned])) return "Check your assigned group's password and try again.";
    saveEnrollments(enrollments.map((enrollment) => enrollment.code === activeCode ? { ...enrollment, group: assigned } : enrollment));
    setGroup(assigned);
  }

  const addReading = useCallback(
    (p: ParsedReading): AddResult => {
      if (!activeCode) return { error: "Open a class first." };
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
    [user, activeCode, group, entries, setEntries, showToast],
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

  const value = { user, enrollmentReady: saved !== null, enrollments, activeCode, openCourse, addCourse, joinGroup, entries, group, setGroup, addReading, setStatus, toast, showToast, hideToast, undoLast };

  return <BenchlogContext.Provider value={value}>{children}</BenchlogContext.Provider>;
}

export function useBenchlog() {
  const ctx = useContext(BenchlogContext);
  if (!ctx) throw new Error("useBenchlog must be used inside <BenchlogProvider>");
  return ctx;
}

/** For pages under the signed-in (app) layout, which guarantees a user. */
export function useCurrentUser() {
  return useBenchlog().user;
}
