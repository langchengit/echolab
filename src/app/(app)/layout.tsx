import { Suspense } from "react";
import type { ReactNode } from "react";
import { ClassWorkspace } from "@/components/layout/ClassWorkspace";
import { Toast } from "@/components/ui/Toast";
import { BenchlogProvider } from "@/context/BenchlogProvider";
import { requireBenchlogUser } from "@/lib/supabase/user";

async function SignedInShell({ children }: { children: ReactNode }) {
  const user = await requireBenchlogUser();

  return (
    <BenchlogProvider key={user.id} user={user}>
      <ClassWorkspace>{children}</ClassWorkspace>
      <Toast />
    </BenchlogProvider>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<main className="muted">Loading your lab…</main>}>
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}
