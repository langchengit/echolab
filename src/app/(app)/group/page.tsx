"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ElementPassword } from "@/components/auth/ElementPassword";
import { Button } from "@/components/ui/Button";
import { useBenchlog } from "@/context/BenchlogProvider";
import { DEMO_COURSES } from "@/services/sampleData";

export default function JoinGroupPage() {
  const { activeCode, joinGroup } = useBenchlog();
  const router = useRouter();
  const [password, setPassword] = useState<string[]>([]);
  const [error, setError] = useState("");
  const course = DEMO_COURSES.find((course) => course.code === activeCode);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = joinGroup(password);
    if (failure) setError(failure);
    else router.replace("/readings");
  }

  return (
    <form className="card enrollment-form" onSubmit={submit}>
      <div>
        <p className="muted">{course?.name}</p>
        <h1>Join your group</h1>
        <p className="muted">Enter the password for the group your instructor assigned you.</p>
      </div>
      <ElementPassword value={password} onChange={(value) => { setPassword(value); setError(""); }} />
      {error && <div className="err" role="alert">{error}</div>}
      <Button type="submit" variant="primary" disabled={password.length !== 3}>Join group</Button>
    </form>
  );
}
