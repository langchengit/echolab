"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useBenchlog, useCurrentUser } from "@/context/BenchlogProvider";
import { navFor, siteConfig } from "@/lib/config";
import { groupOf } from "@/lib/readings";
import { Button } from "@/components/ui/Button";

export function Header() {
  const user = useCurrentUser();
  const { signOut } = useBenchlog();
  const pathname = usePathname();
  const router = useRouter();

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
        <Button
          size="sm"
          onClick={() => {
            signOut();
            router.push("/login");
          }}
        >
          Sign out
        </Button>
      </div>
    </header>
  );
}
