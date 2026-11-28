"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/types";
import { useBenchlog } from "@/context/BenchlogProvider";
import { homeFor, siteConfig } from "@/lib/config";
import { DEMO_USERS } from "@/services/sampleData";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";

export function LoginForm() {
  const { signIn } = useBenchlog();
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");
  const [email, setEmail] = useState(DEMO_USERS.student.email);
  const [pw, setPw] = useState("benchlog-demo");
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState("CHEM-11B");
  const [err, setErr] = useState("");

  function changeRole(r: Role) {
    setRole(r);
    setEmail(DEMO_USERS[r].email);
    setErr("");
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    let e = "";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e = "Enter your school email, like name@school.edu.";
    else if (pw.length < 6) e = "Password needs at least 6 characters.";
    else if (role === "student" && !code.trim()) e = "Enter the class code your teacher gave you.";
    setErr(e);
    if (e) return;
    // TODO: replace with a real sign-in request.
    const user = signIn(role);
    router.push(homeFor(user.role));
  }

  return (
    <form className="card" noValidate onSubmit={submit}>
      <div className="brand">
        <i />
        {siteConfig.name}
      </div>
      <div>
        <h1 id="login-title">Sign in to your lab</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          {siteConfig.description}
        </p>
      </div>
      <Segmented
        label="I am a"
        value={role}
        onChange={changeRole}
        options={[
          { value: "student", label: "Student" },
          { value: "teacher", label: "Teacher" },
        ]}
      />
      <label className="field">
        Email
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        Password
        <span className="row" style={{ flexWrap: "nowrap" }}>
          <input
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            style={{ flex: 1 }}
          />
          <Button onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
            {showPw ? "Hide" : "Show"}
          </Button>
        </span>
      </label>
      {role === "student" && (
        <label className="field">
          Class code
          <input type="text" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} style={{ textTransform: "uppercase" }} />
        </label>
      )}
      <div className="err" role="alert">
        {err}
      </div>
      <Button variant="primary" type="submit" style={{ minHeight: 46 }}>
        Sign in
      </Button>
      <p className="note" style={{ margin: 0 }}>
        Demo build with sample accounts filled in. Real sign-in runs on your server.
      </p>
    </form>
  );
}
