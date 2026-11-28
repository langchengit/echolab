import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, sessionCookieOptions } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  const isHome = request.nextUrl.pathname === "/";
  let response = NextResponse.next({ request });

  function redirectTo(path: string) {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  if (!config) return isHome ? response : redirectTo("/login");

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
  if (error || !data?.claims.sub) return isHome ? response : redirectTo("/login");
  if (isHome) {
    return redirectTo(data.claims.app_metadata?.benchlog_role === "teacher" ? "/class" : "/readings");
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/readings/:path*", "/charts/:path*", "/class/:path*"],
};
