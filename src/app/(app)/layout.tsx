"use client";

// Signed-in shell. Client-side guard for the demo; move to proxy.ts + a session cookie for real auth.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useBenchlog } from "@/context/BenchlogProvider";
import { Header } from "@/components/layout/Header";

export default function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = useBenchlog();
  const router = useRouter();

  useEffect(() => {
    if (!user) router.replace("/login");
  }, [user, router]);

  if (!user) return null;
  return (
    <>
      <Header />
      <main>{children}</main>
    </>
  );
}
