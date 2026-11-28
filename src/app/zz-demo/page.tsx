"use client";
// TEMPORARY: renders real app pages with sample data for demo-video recording. Delete after use.
import { useEffect, useSyncExternalStore } from "react";
import { BenchlogProvider, useBenchlog } from "@/context/BenchlogProvider";
import { Header } from "@/components/layout/Header";
import { Toast } from "@/components/ui/Toast";
import GroupPage from "@/app/(app)/group/page";
import ReadingsPage from "@/app/(app)/readings/page";
import ClassPage from "@/app/(app)/class/page";
import ChartsPage from "@/app/(app)/charts/page";
import type { User } from "@/types";

const student: User = { workspace: "student", id: "demo-s", email: "minglang@school.edu", name: "Minglang Chen", ini: "MC", role: "student", institution: "Demo High" };
const teacher: User = { workspace: "student", id: "demo-t", email: "r.alvarez@school.edu", name: "Ms. Alvarez", ini: "RA", role: "teacher", institution: "Demo High" };
const SCENES = {
  group: { user: student, Page: GroupPage, joined: false },
  readings: { user: student, Page: ReadingsPage, joined: true },
  class: { user: teacher, Page: ClassPage, joined: true },
  charts: { user: teacher, Page: ChartsPage, joined: true },
} as const;
type SceneName = keyof typeof SCENES;

// Group A's original sample run (S5 = 0.92 is the outlier the app flags).
const BASE = [0.38, 0.41, 0.42, 0.51, 0.92, 0.47];
const SEED = [0, 10, 20].flatMap((tp, ti) =>
  BASE.slice(0, [6, 6, 2][ti]).map((b, i) => ({ s: i + 1, tp, v: +(b * [1, 1.18, 1.31][ti] + (((i * 7 + ti * 3) % 5) - 2) * 0.006).toFixed(2) })),
);

function Open({ Page, seed }: { Page: () => React.ReactNode; seed: boolean }) {
  const { enrollments, activeCode, openCourse, entries, addReading, hideToast } = useBenchlog();
  const ready = !seed || entries.length >= SEED.length;
  useEffect(() => {
    if (!activeCode && enrollments.some((e) => e.code === "CHEM-11B")) openCourse("CHEM-11B");
  }, [enrollments, activeCode, openCourse]);
  // add one sample reading per render until the run is filled in, then clear the toast once
  useEffect(() => {
    if (!activeCode || !seed) return;
    if (entries.length < SEED.length) addReading(SEED[entries.length]);
    else if (entries.length === SEED.length) hideToast();
  }, [activeCode, seed, entries, addReading, hideToast]);
  return activeCode && ready ? (
    <>
      <Header />
      <main><Page /></main>
      <Toast />
    </>
  ) : null;
}

// Read ?scene= once on the client and set up its enrollment before the provider reads storage.
let scene: SceneName | null = null;
function readScene() {
  if (!scene) {
    scene = (new URLSearchParams(location.search).get("scene") ?? "readings") as SceneName;
    const s = SCENES[scene];
    localStorage.clear();
    localStorage.setItem(`benchlog.enrollments:${s.user.institution}:${s.user.email}`,
      JSON.stringify([{ code: "CHEM-11B", ...(s.joined && s.user.role === "student" ? { group: "A" } : {}) }]));
  }
  return scene;
}
const noSubscribe = () => () => {};

export default function Demo() {
  const name = useSyncExternalStore(noSubscribe, readScene, () => null);
  if (!name) return null;
  const s = SCENES[name];
  return (
    <BenchlogProvider user={s.user}>
      <Open Page={s.Page} seed={s.joined} />
    </BenchlogProvider>
  );
}
