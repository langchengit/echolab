import { Suspense } from "react";
import { siteConfig } from "@/lib/config";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { AuthForm, ConfirmationNotice } from "./AuthForm";
import styles from "./AuthScreen.module.css";

export function AuthScreen({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";

  return (
    <main className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.visual} aria-hidden="true" />
        <section className={styles.panel} aria-labelledby="auth-title">
          <div className={styles.wordmark}>
            <span className={styles.mark} aria-hidden="true"><i /><i /><i /></span>
            {siteConfig.name}
          </div>
          <header className={styles.heading}>
            <h1 id="auth-title">{isSignup ? "Create your account" : "Sign in to your lab"}</h1>
            <p>
              {isSignup
                ? "Set up your digital lab notebook with your school email."
                : "Open your lab notebook to log readings and review your results."}
            </p>
          </header>
          {!isSignup && (
            <Suspense fallback={null}>
              <ConfirmationNotice />
            </Suspense>
          )}
          <AuthForm mode={mode} configured={Boolean(getSupabaseConfig())} />
        </section>
      </div>
    </main>
  );
}
