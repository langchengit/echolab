import * as z from "zod";
import { labCommand } from "@/lib/labSchema";
import { executeLabCommand, getWorkspaceMode, setVoiceLab, voiceConnection, WorkspaceError } from "@/lib/labWorkspace";
import { createSupabase } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };
const response = (data: unknown, status = 200) => Response.json(data, { status, headers });
const bearer = (request: Request) => request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
const pairing = z.object({
  action: z.enum(["connect", "select", "disconnect"]),
  code: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,29}$/),
  labId: z.uuid(),
});

function failure(error: unknown) {
  if (error instanceof WorkspaceError) return response({ error: error.message }, error.status);
  console.error("VoiceOS lab request failed", error);
  return response({ error: "VoiceOS is temporarily unavailable. Try again." }, 500);
}

export function GET(request: Request) {
  const token = bearer(request);
  if (!token) return response({ error: "A VoiceOS connection key is required." }, 401);
  try {
    return response(voiceConnection(token).context);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    if (request.headers.has("authorization")) {
      const token = bearer(request);
      if (!token) return response({ error: "A valid VoiceOS connection key is required." }, 401);
      const { actor } = voiceConnection(token);
      const command = labCommand.safeParse(await request.json().catch(() => null));
      if (!command.success || command.data.action !== "contribute" || !command.data.requestId) {
        return response({ error: "Send a reading for the active lab." }, 400);
      }
      const { requestId } = command.data;
      const result = executeLabCommand(actor, command.data, token);
      const entry = result?.contributions.find((item) => item.id === requestId);
      return response({ warnings: result?.warnings.audio ? entry?.warnings.map((item) => item.text) ?? [] : [] });
    }

    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || URL.parse(origin)?.host !== host) return response({ error: "Reload the lab page and try again." }, 403);
    const supabase = await createSupabase({ writable: true });
    const auth = await supabase?.auth.getUser();
    const user = auth?.data.user;
    if (!user?.email) return response({ error: "Sign in first." }, 401);
    const claims = await supabase?.auth.getClaims();
    if (getWorkspaceMode(claims?.data?.claims.session_id) !== "student") {
      return response({ error: "Sign in to the student workspace." }, 403);
    }
    const command = pairing.safeParse(await request.json().catch(() => null));
    if (!command.success) return response({ error: "Choose a lab." }, 400);
    const { action, code, labId } = command.data;
    const displayName = user.user_metadata.display_name;
    const name = typeof displayName === "string" && displayName.trim() ? displayName.trim().slice(0, 80) : user.email;
    return response(setVoiceLab({ email: user.email, name }, code, labId, action));
  } catch (error) {
    return failure(error);
  }
}
