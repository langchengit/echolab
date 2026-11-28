import type { AuthResult } from "@/app/auth/session/route";

export async function submitAuth(body: FormData): Promise<AuthResult> {
  const response = await fetch("/auth/session", { method: "POST", body });
  return response.json();
}
