"use client";

// App-wide client state: signed-in user, readings, selected group, toast + undo.
// Swap the in-memory pieces for real API calls when a backend exists.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AddResult, Entry, EntryStatus, GroupSelection, ParsedReading, Role, ToastState, User } from "@/types";
import { SAMPLES, TIMEPOINTS, WAVELENGTH_NM } from "@/lib/config";
import { isFlagged, isLive, nextTimepoint } from "@/lib/readings";
import { nowTime } from "@/lib/utils";
import { buildSampleEntries, DEMO_USERS } from "@/services/sampleData";

interface BenchlogContextValue {
  user: User | null;
  signIn: (role: Role) => User;
  signOut: () => void;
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

export function BenchlogProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [entries, setEntries] = useState<Entry[]>(buildSampleEntries);
  const [group, setGroup] = useState<GroupSelection>("A");
  const [toast, setToast] = useState<ToastState | null>(null);
  const undoStack = useRef<{ id: number; replaced?: number }[]>([]);
  const nextId = useRef(entries.length + 1);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = useCallback((msg: string, canUndo = false) => setToast({ msg, canUndo }), []);
  const hideToast = useCallback(() => setToast(null), []);

  const signIn = useCallback((role: Role) => {
    const u = DEMO_USERS[role];
    setUser(u);
    setGroup(u.group ?? "A");
    return u;
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    setToast(null);
  }, []);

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
      setEntries(next);
      undoStack.current.push({ id: entry.id, replaced: prev?.id });
      showToast(
        `Saved S${entry.s} · ${tp} min · ${entry.v.toFixed(2)}${prev ? " (replaced earlier reading)" : ""}${
          isFlagged(next, entry) ? " · looks unusual" : ""
        }`,
        true,
      );
      return { ok: true };
    },
    [user, group, entries, showToast],
  );

  const setStatus = useCallback((id: number, st: EntryStatus) => {
    setEntries((es) => es.map((e) => (e.id === id ? { ...e, st } : e)));
  }, []);

  const undoLast = useCallback(() => {
    const u = undoStack.current.pop();
    if (!u) return;
    setEntries((es) =>
      es.filter((e) => e.id !== u.id).map((e) => (e.id === u.replaced ? { ...e, st: "" as const } : e)),
    );
    showToast("Entry removed");
  }, [showToast]);

  const value = useMemo(
    () => ({ user, signIn, signOut, entries, group, setGroup, addReading, setStatus, toast, showToast, hideToast, undoLast }),
    [user, signIn, signOut, entries, group, addReading, setStatus, toast, showToast, hideToast, undoLast],
  );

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
