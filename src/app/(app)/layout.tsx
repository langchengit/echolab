"use client";

// Signed-in shell. Client-side guard for the demo; move to proxy.ts + a session cookie for real auth.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useBenchlog } from "@/context/BenchlogProvider";
import { Header } from "@/components/layout/Header";

export default function AppLayout({ children }: LayoutProps<"/">) {
  const { user, activeCode, enrollments } = useBenchlog();
  const pathname = usePathname();
  const router = useRouter();
  const joined = enrollments.find((enrollment) => enrollment.code === activeCode)?.group;
  let redirectTo: string | null = null;
  if (!user) redirectTo = "/login";
  else if (pathname !== "/classes") {
    if (!activeCode) redirectTo = "/classes";
    else if (user.role === "student" && !joined && pathname !== "/group") redirectTo = "/group";
    else if (pathname === "/group" && (joined || user.role === "teacher")) redirectTo = user.role === "teacher" ? "/class" : "/readings";
  }

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (redirectTo) return null;
  return (
    <>
      <Header />
      <main>{children}</main>
    </>
  );
}
