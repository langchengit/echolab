"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useBenchlog } from "@/context/BenchlogProvider";
import { Header } from "./Header";

export function ClassWorkspace({ children }: { children: ReactNode }) {
  const { user, activeCode, enrollments, enrollmentReady } = useBenchlog();
  const pathname = usePathname();
  const router = useRouter();
  const enrollment = enrollments.find((item) => item.code === activeCode);
  let destination: string | undefined;

  if (user.workspace === "professor" && pathname !== "/professor") destination = "/professor";
  else if (user.workspace === "student" && pathname === "/professor") destination = "/classes";
  else if (user.workspace === "student" && pathname !== "/classes") {
    if (!enrollment) destination = "/classes";
    else if (user.role === "student" && !enrollment.group && pathname !== "/group") destination = "/group";
    else if (pathname === "/group" && (enrollment.group || user.role === "teacher")) {
      destination = user.role === "teacher" ? "/class" : "/readings";
    }
  }

  useEffect(() => {
    if (enrollmentReady && destination) router.replace(destination);
  }, [enrollmentReady, destination, router]);

  if (!enrollmentReady || destination) return <main className="muted">Loading your lab…</main>;

  return (
    <>
      <Header />
      <main>{children}</main>
    </>
  );
}
