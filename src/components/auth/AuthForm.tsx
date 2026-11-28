"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { submitAuth } from "@/lib/supabase/submitAuth";
import { Button } from "@/components/ui/Button";
import { DictationButton } from "@/components/ui/DictationButton";
import styles from "./AuthScreen.module.css";

export function ConfirmationNotice() {
  const params = useSearchParams();
  if (params.get("confirmation") !== "retry") return null;

  return (
    <p className={styles.notice} role="status">
      This link didn’t sign you in. If your email is confirmed, sign in below.
      Otherwise, open the confirmation link in the browser where you signed up.
    </p>
  );
}

export function AuthForm({ mode, configured }: { mode: "login" | "signup"; configured: boolean }) {
  const isSignup = mode === "signup";
  const [error, setError] = useState("");
  const [checkEmail, setCheckEmail] = useState(false);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [dictation, setDictation] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const institutionInput = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setError("");
    setPending(true);
    try {
      const result = await submitAuth(new FormData(form));
      if ("redirectTo" in result) {
        window.location.replace(result.redirectTo);
        return;
      }
      if ("checkEmail" in result) {
        setCheckEmail(true);
        return;
      }
      setError(result.error);
    } catch {
      setError("We couldn’t connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (checkEmail) {
    return (
      <div className={styles.confirmation} role="status">
        <h2>Check your inbox</h2>
        <p>Open the confirmation link in this browser. If you already have an account, you can sign in.</p>
        <Link href="/login">Go to sign in</Link>
      </div>
    );
  }

  return (
    <>
      <form method="post" onSubmit={handleSubmit} className={styles.form} aria-busy={pending}>
        <input type="hidden" name="mode" value={mode} />
        {!isSignup && <fieldset className={styles.modePicker} disabled={pending}>
          <legend>Sign in as</legend>
          <label><input type="radio" name="workspace" value="student" defaultChecked /> Student</label>
          <label><input type="radio" name="workspace" value="professor" /> Professor</label>
        </fieldset>}
        {!configured && (
          <p className={styles.notice}>Account access is unavailable until Supabase is connected.</p>
        )}
        {isSignup && (
          <div className={styles.field}>
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              autoComplete="nickname"
              placeholder="Your name"
              maxLength={80}
              required
            />
          </div>
        )}
        <div className={styles.field}>
          <label htmlFor="email">School email</label>
          <input
            id="email"
            ref={emailInput}
            name="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@school.edu"
            maxLength={254}
            required
          />
          {dictation && <DictationButton label="Dictate school email" onTranscript={(spoken) => {
            if (!emailInput.current) return;
            emailInput.current.value = spoken.replace(/\bat sign\b|\bat\b/gi, "@").replace(/\bdot\b/gi, ".").replace(/\s+/g, "").replace(/\.$/, "");
          }} />}
        </div>
        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <div className={styles.password}>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder={isSignup ? "At least 8 characters" : "Enter your password"}
              minLength={isSignup ? 8 : undefined}
              required
            />
            <button type="button" onClick={() => setShowPassword((visible) => !visible)}>
              {showPassword ? "Hide" : "Show"}<span className="sr-only"> password</span>
            </button>
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="institution">Institution name</label>
          <input id="institution" name="institution" ref={institutionInput} type="text" autoComplete="organization" maxLength={120} required />
          {dictation && <DictationButton label="Dictate institution" onTranscript={(spoken) => {
            if (institutionInput.current) institutionInput.current.value = spoken.replace(/\.$/, "");
          }} />}
        </div>
        <Button size="sm" aria-pressed={dictation} onClick={() => setDictation(!dictation)}>{dictation ? "Hide dictation controls" : "Use dictation"}</Button>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <Button className={styles.submit} variant="primary" type="submit" disabled={pending || !configured}>
          {pending ? (isSignup ? "Creating account…" : "Signing in…") : (isSignup ? "Create account" : "Sign in")}
          <span aria-hidden="true">→</span>
        </Button>
      </form>
      <p className={styles.switch}>
        {isSignup ? "Already have an account?" : "New to EchoLab?"}{" "}
        <Link href={isSignup ? "/login" : "/signup"}>{isSignup ? "Sign in" : "Create an account"}</Link>
      </p>
    </>
  );
}
