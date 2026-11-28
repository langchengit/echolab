import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { requireBenchlogUser } from "@/lib/supabase/user";

async function TeacherView({ children }: { children: ReactNode }) {
  const user = await requireBenchlogUser();
  if (user.role !== "teacher") redirect("/readings");

  return children;
}

export default function ClassLayout({ children }: LayoutProps<"/class">) {
  return (
    <Suspense fallback={null}>
      <TeacherView>{children}</TeacherView>
    </Suspense>
  );
}
