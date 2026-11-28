"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitAuth } from "@/lib/supabase/submitAuth";
import { useCurrentUser } from "@/context/BenchlogProvider";
import { navFor, siteConfig } from "@/lib/config";
import { groupOf } from "@/lib/readings";
import { Button } from "@/components/ui/Button";

export function Header() {
  const user = useCurrentUser();
  const pathname = usePathname();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function signOut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await submitAuth(formData);
      if ("redirectTo" in result) {
        window.location.replace(result.redirectTo);
        return;
      }
      setError("error" in result ? result.error : "Sign-out failed. Please try again.");
    } catch {
      setError("We couldn’t connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <header className="app-header">
      <div className="brand">
        <i />
        {siteConfig.name}
      </div>
      <span className="muted">{siteConfig.runLabel}</span>
      <nav aria-label="Views">
        {navFor(user.role).map((item) => (
          <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="who">
        <span>
          {user.name}{" "}
          <span className="muted role">
            · {user.role === "teacher" ? "Teacher" : `Student, ${groupOf(user.group!).name}`}
          </span>
        </span>
        <form method="post" onSubmit={signOut}>
          <input type="hidden" name="mode" value="logout" />
          <Button size="sm" type="submit" disabled={pending}>
            {pending ? "Signing out…" : "Sign out"}
          </Button>
          {error && <p className="err" role="alert">{error}</p>}
        </form>
      </div>
    </header>
  );
}
