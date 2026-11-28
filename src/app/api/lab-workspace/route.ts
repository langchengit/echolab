import { createSupabase } from "@/lib/supabase/server";
import { labCommand } from "@/lib/labSchema";
import { executeLabCommand, getWorkspaceMode, listLabClasses, WorkspaceError } from "@/lib/labWorkspace";

const headers = { "Cache-Control": "private, no-store" };

async function account() {
  const supabase = await createSupabase({ writable: true });
  const auth = await supabase?.auth.getUser();
  const user = auth?.data.user;
  if (!user?.email) return;
  const name = user.user_metadata.display_name;
  const claims = await supabase?.auth.getClaims();
  return {
    email: user.email,
    name: typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : user.email,
    workspace: getWorkspaceMode(claims?.data?.claims.session_id),
  };
}

export async function GET(request: Request) {
  const actor = await account();
  if (!actor) return Response.json({ error: "Sign in first." }, { status: 401, headers });
  const manager = new URL(request.url).searchParams.get("mode") === "professor";
  if (manager !== (actor.workspace === "professor")) {
    return Response.json({ error: "Sign in to the matching workspace." }, { status: 403, headers });
  }
  return Response.json({ courses: listLabClasses(actor.email, manager) }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || URL.parse(origin)?.host !== host) {
    return Response.json({ error: "Reload this page and try again." }, { status: 403, headers });
  }
  const actor = await account();
  if (!actor) return Response.json({ error: "Sign in first." }, { status: 401, headers });
  const command = labCommand.safeParse(await request.json().catch(() => null));
  if (!command.success) return Response.json({ error: command.error.issues[0]?.message ?? "Check the form." }, { status: 400, headers });
  const studentAction = ["joinClass", "joinGroup", "contribute"].includes(command.data.action);
  if (studentAction !== (actor.workspace === "student")) {
    return Response.json({ error: "Sign in to the matching workspace." }, { status: 403, headers });
  }
  try {
    return Response.json({ course: executeLabCommand(actor, command.data) }, { headers });
  } catch (error) {
    if (error instanceof WorkspaceError) return Response.json({ error: error.message }, { status: error.status, headers });
    throw error;
  }
}
