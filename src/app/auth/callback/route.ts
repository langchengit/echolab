import { NextResponse, type NextRequest } from "next/server";
import { homeFor } from "@/lib/config";
import { createSupabase } from "@/lib/supabase/server";
import { benchlogRole } from "@/lib/supabase/user";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let destination = "/login?confirmation=retry";

  if (code) {
    const supabase = await createSupabase({ writable: true });
    const result = await supabase?.auth.exchangeCodeForSession(code);
    if (result?.data.user && !result.error) {
      destination = homeFor(benchlogRole(result.data.user));
    }
  }

  const response = NextResponse.redirect(new URL(destination, request.url));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
