"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useBenchlog } from "@/context/BenchlogProvider";
import { siteConfig } from "@/lib/config";
import { DEMO_ACCOUNT_PASSWORD, DEMO_INSTITUTION, DEMO_USERS } from "@/services/sampleData";
import { Button } from "@/components/ui/Button";

export function LoginForm() {
  const { signIn } = useBenchlog();
  const router = useRouter();
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim().toLowerCase();
    const institution = String(fields.get("institution")).trim().toLowerCase();
    const user = DEMO_USERS.find((account) => account.email === email && account.institution.toLowerCase() === institution);
    if (!user || fields.get("password") !== DEMO_ACCOUNT_PASSWORD) {
      setError("Check your school email, password, and institution.");
      return;
    }
    signIn(user);
    router.replace("/classes");
  }

  return (
    <form className="card" onSubmit={submit} onChange={() => setError("")}>
      <div className="brand"><i />{siteConfig.name}</div>
      <h1 id="login-title">Sign in to Benchlog</h1>
      <label className="field">
        School email
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <label className="field">
        Institution name
        <input name="institution" type="text" autoComplete="organization" required />
      </label>
      {error && <div className="err" role="alert">{error}</div>}
      <Button variant="primary" type="submit">Sign in</Button>
      <p className="note">Demo login: {DEMO_USERS[0].email} / {DEMO_ACCOUNT_PASSWORD} / {DEMO_INSTITUTION}</p>
    </form>
  );
}
