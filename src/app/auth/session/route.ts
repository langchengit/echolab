import type { AuthError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabase } from "@/lib/supabase/server";
import { forgetWorkspaceMode, rememberWorkspaceMode } from "@/lib/labWorkspace";

export type AuthResult =
  | { error: string }
  | { checkEmail: true }
  | { redirectTo: string };

function reply(result: AuthResult, status = 200) {
  return NextResponse.json(result, { status, headers: { "Cache-Control": "private, no-store" } });
}

function readString(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}

function authError(error: AuthError) {
  const status = error.status && error.status >= 400 ? error.status : 502;
  switch (error.code) {
    case "invalid_credentials":
      return reply({ error: "That email or password is incorrect. Please try again." }, status);
    case "email_not_confirmed":
      return reply({ error: "Confirm your email using the link in your inbox before signing in." }, status);
    case "weak_password":
      return reply({ error: "Choose a stronger password that meets your lab’s password requirements." }, status);
    case "over_email_send_rate_limit":
      // Supabase's built-in mailer allows only a few auth emails per hour for the whole project.
      return reply({ error: "We’ve hit the hourly limit for sign-up emails. Try again later, or ask your lab administrator." }, status);
    case "over_request_rate_limit":
      return reply({ error: "Too many attempts. Wait a moment and try again." }, status);
    case "email_address_not_authorized":
      // Built-in mailer only delivers to the Supabase project's team members.
      return reply({ error: "We can’t send a confirmation email to that address yet. Ask your lab administrator." }, status);
    case "signup_disabled":
      return reply({ error: "Account creation is currently closed." }, status);
    default:
      return reply({ error: "We couldn’t complete the request. Please try again." }, status);
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const originUrl = origin ? URL.parse(origin) : null;
  if (!originUrl || !["https:", "http:"].includes(originUrl.protocol) || originUrl.host !== host) {
    return reply({ error: "Reload this page and try again." }, 403);
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) return reply({ error: "The form could not be read." }, 400);

  const mode = formData.get("mode");
  if (mode !== "login" && mode !== "signup" && mode !== "logout") {
    return reply({ error: "The request was invalid." }, 400);
  }

  const supabase = await createSupabase({ writable: true });
  if (!supabase) return reply({ error: "Ask your lab administrator to finish setting up sign-in." }, 503);

  if (mode === "logout") {
    const claims = await supabase.auth.getClaims();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return reply({ error: "Sign-out failed. Please try again." }, 502);
    forgetWorkspaceMode(claims.data?.claims.session_id);
    return reply({ redirectTo: "/login" });
  }

  const existing = await supabase.auth.getClaims();
  if (existing.data?.claims.sub) return reply({ error: "Sign out before starting another session." }, 409);

  const email = readString(formData, "email").trim();
  const password = readString(formData, "password");
  const institution = readString(formData, "institution").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || email.length > 254) {
    return reply({ error: "Enter a valid email address." }, 400);
  }
  if (!password) return reply({ error: "Enter your password." }, 400);
  if (!institution || institution.length > 120) return reply({ error: "Enter an institution name of up to 120 characters." }, 400);

  if (mode === "signup") {
    const name = readString(formData, "displayName").trim();
    if (!name || name.length > 80) return reply({ error: "Enter a display name of up to 80 characters." }, 400);
    if (password.length < 8) return reply({ error: "Use at least 8 characters for your password." }, 400);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name, institution }, emailRedirectTo: new URL("/auth/callback", originUrl).href },
    });

    if (error?.code === "user_already_exists" || error?.code === "email_exists") {
      return reply({ error: "This email already has an account. Go to Sign in and use your existing password." }, 409);
    }
    if (error) return authError(error);
    if (!data.session) return reply({ checkEmail: true });
    return reply({ redirectTo: "/classes" });
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return authError(error);
  const savedInstitution = data.user.user_metadata.institution;
  if (typeof savedInstitution === "string" && savedInstitution.toLowerCase() !== institution.toLowerCase()) {
    await supabase.auth.signOut({ scope: "local" });
    return reply({ error: "Check the institution name on your account." }, 401);
  }
  const workspace = formData.get("workspace") === "professor" ? "professor" : "student";
  if (workspace === "professor") {
    const claims = await supabase.auth.getClaims(data.session.access_token);
    const sessionId = claims.data?.claims.session_id;
    if (typeof sessionId !== "string") {
      await supabase.auth.signOut({ scope: "local" });
      return reply({ error: "Could not start a professor session. Please try again." }, 502);
    }
    rememberWorkspaceMode(sessionId, workspace);
  }
  return reply({ redirectTo: workspace === "professor" ? "/professor" : "/classes" });
}
