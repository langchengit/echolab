import type { User as SupabaseUser } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import type { GroupId, Role, User } from "@/types";
import { createSupabase } from "./server";
import { getWorkspaceMode } from "@/lib/labWorkspace";

export function benchlogRole(user: SupabaseUser): Role {
  return user.app_metadata.benchlog_role === "teacher" ? "teacher" : "student";
}

export const requireBenchlogUser = cache(async (): Promise<User> => {
  await connection();
  const supabase = await createSupabase({ writable: false });
  if (!supabase) redirect("/login");

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user?.email) redirect("/login");
  const claims = await supabase.auth.getClaims();
  const workspace = getWorkspaceMode(claims.data?.claims.session_id);

  const email = user.email;
  const displayName = user.user_metadata.display_name;
  const name = (typeof displayName === "string" && displayName.trim().slice(0, 80))
    || email.split("@")[0];
  const ini = name.split(/\s+/u).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toUpperCase();
  const role = benchlogRole(user);
  const assignedGroup = user.app_metadata.benchlog_group;
  const group: GroupId = assignedGroup === "B" || assignedGroup === "C" ? assignedGroup : "A";

  const institution = user.user_metadata.institution;
  return {
    id: user.id, email, name, ini, role, workspace,
    institution: typeof institution === "string" ? institution : "",
    defaultGroup: role === "student" ? group : undefined,
  };
});
