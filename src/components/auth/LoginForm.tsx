"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/types";
import { useBenchlog } from "@/context/BenchlogProvider";
import { homeFor, siteConfig } from "@/lib/config";
import { checkPassword, DEMO_USERS } from "@/services/sampleData";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { ElementPassword } from "./ElementPassword";

const PASSWORD_LENGTH = 3;

export function LoginForm() {
  const { signIn } = useBenchlog();
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");
  const [email, setEmail] = useState(DEMO_USERS.student.email);
  const [password, setPassword] = useState<string[]>([]);
  const [code, setCode] = useState("CHEM-11B");
  const [err, setErr] = useState("");
  const [shaking, setShaking] = useState(false);

  function changeRole(r: Role) {
    setRole(r);
    setEmail(DEMO_USERS[r].email);
    setErr("");
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    attempt(password);
  }

  /** Runs on submit and automatically once the last element is picked. */
  function attempt(password: string[]) {
    let e = "";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e = "Enter your school email, like name@school.edu.";
    else if (password.length !== PASSWORD_LENGTH) e = `Pick ${PASSWORD_LENGTH} elements for your password.`;
    else if (role === "student" && !code.trim()) e = "Enter the class code your teacher gave you.";
    setErr(e);
    if (e) return;
    if (!checkPassword(password)) {
      setErr("That combination isn’t right. Try again.");
      setShaking(true); // cleared, along with the password, when the shake ends
      return;
    }
    // TODO: send email + password.join("-") to a real sign-in endpoint.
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
      <div className="form-grid">
        <label className="field">
          Email
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {role === "student" && (
          <label className="field">
            Class code
            <input type="text" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} style={{ textTransform: "uppercase" }} />
          </label>
        )}
      </div>
      <ElementPassword
        value={password}
        onChange={(v) => {
          setPassword(v);
          if (v.length === PASSWORD_LENGTH) attempt(v);
          else if (err) setErr("");
        }}
        length={PASSWORD_LENGTH}
        shaking={shaking}
        onShakeEnd={() => {
          setShaking(false);
          setPassword([]);
        }}
      />
      <div className="err" role="alert">
        {err}
      </div>
      <Button variant="primary" type="submit" style={{ minHeight: 46 }}>
        Sign in
      </Button>
      <p className="note" style={{ margin: 0 }}>
        Demo build: the sample password is C · Fe · Au. Real sign-in runs on your server.
      </p>
    </form>
  );
}
