import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <section className="login" aria-labelledby="login-title">
      <LoginForm />
    </section>
  );
}
