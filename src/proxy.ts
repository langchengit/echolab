import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, sessionCookieOptions } from "@/lib/supabase/config";
import { getWorkspaceMode } from "@/lib/labWorkspace";

export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  const pathname = request.nextUrl.pathname;
  const isHome = pathname === "/";
  const isAuthPage = pathname === "/login" || pathname === "/signup";
  let response = NextResponse.next({ request });

  function redirectTo(path: string) {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  if (!config) return isHome || isAuthPage ? response : redirectTo("/login");

  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (updates, headers) => {
        for (const { name, value } of updates) request.cookies.set(name, value);
        const next = NextResponse.next({ request });
        for (const cookie of response.cookies.getAll()) next.cookies.set(cookie);
        for (const header of ["Cache-Control", "Expires", "Pragma"]) {
          const value = response.headers.get(header);
          if (value) next.headers.set(header, value);
        }
        for (const { name, value, options } of updates) next.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) next.headers.set(name, value);
        response = next;
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return isHome || isAuthPage ? response : redirectTo("/login");
  const professor = getWorkspaceMode(data.claims.session_id) === "professor";
  const home = professor ? "/professor" : "/classes";
  const professorPage = pathname === "/professor" || pathname.startsWith("/professor/");
  if (isHome || isAuthPage || professor !== professorPage) return redirectTo(home);

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/login", "/signup", "/classes/:path*", "/professor/:path*", "/group/:path*", "/readings/:path*", "/charts/:path*", "/class/:path*"],
};
