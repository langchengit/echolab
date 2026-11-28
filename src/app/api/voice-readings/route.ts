import { createSupabase } from "@/lib/supabase/server";
import { listVoiceReadings } from "@/lib/voiceReadings";
import { getWorkspaceMode } from "@/lib/labWorkspace";
import { DEMO_COURSES, GROUPS } from "@/services/sampleData";

export async function GET(request: Request) {
  const supabase = await createSupabase({ writable: true });
  const auth = await supabase?.auth.getUser();
  const email = auth?.data.user?.email;
  if (!email) return Response.json({ error: "Sign in first." }, { status: 401 });
  const claims = await supabase?.auth.getClaims();
  if (getWorkspaceMode(claims?.data?.claims.session_id) !== "student") {
    return Response.json({ error: "Sign in to the student workspace." }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const course = DEMO_COURSES.find((course) => course.code === params.get("course"));
  const group = GROUPS.find((group) => group.id === params.get("group"));
  if (!course || !group) return Response.json({ error: "Unknown course or group." }, { status: 400 });
  const readings = await listVoiceReadings({ email, course: course.code, group: group.id });
  return Response.json(readings, { headers: { "Cache-Control": "private, no-store" } });
}
