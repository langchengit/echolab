"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ElementPassword } from "@/components/auth/ElementPassword";
import { Button } from "@/components/ui/Button";
import { useBenchlog, useCurrentUser } from "@/context/BenchlogProvider";
import { DEMO_COURSES } from "@/services/sampleData";

export default function ClassesPage() {
  const { enrollments, addCourse, openCourse } = useBenchlog();
  const user = useCurrentUser();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState<string[]>([]);
  const [error, setError] = useState("");

  function closeForm() {
    setAdding(false);
    setCode("");
    setPassword([]);
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = addCourse(code, password);
    if (failure) setError(failure);
    else closeForm();
  }

  return (
    <>
      <div>
        {user.institution && <p className="muted">{user.institution}</p>}
        <h1>Your classes</h1>
        {enrollments.length === 0 && <p className="muted">Add a class using the code and password from your instructor.</p>}
      </div>
      <div className="class-grid">
        {enrollments.map((enrollment) => {
          const course = DEMO_COURSES.find((course) => course.code === enrollment.code);
          if (!course) return null;
          const mark = course.students[user.email]?.mark;
          return (
            <button
              key={course.code}
              type="button"
              className="card class-tile"
              onClick={() => {
                openCourse(course.code);
                router.push(user.role === "teacher" ? "/class" : enrollment.group ? "/readings" : "/group");
              }}
            >
              <strong>{course.name}<small className="muted">{course.code}</small></strong>
              {user.role === "student" && <span className="class-mark" aria-label={mark == null ? "No mark yet" : `Mark so far ${mark}%`}>{mark == null ? "—" : `${mark}%`}</span>}
              <span className="class-instructor muted">{course.instructor}</span>
            </button>
          );
        })}
        <button type="button" className="card class-tile add-tile" onClick={() => setAdding(true)} aria-expanded={adding} aria-controls="add-class">
          <span aria-hidden="true">+</span> Add a class
        </button>
      </div>
      {adding && (
        <form id="add-class" className="card enrollment-form" onSubmit={submit}>
          <h2>Add a class</h2>
          <label className="field">
            Course code
            <input type="text" required autoFocus value={code} onChange={(event) => { setCode(event.target.value); setError(""); }} />
          </label>
          <ElementPassword value={password} onChange={(value) => { setPassword(value); setError(""); }} />
          {error && <div className="err" role="alert">{error}</div>}
          <div className="row">
            <Button type="submit" variant="primary" disabled={password.length !== 3}>Add class</Button>
            <Button onClick={closeForm}>Cancel</Button>
          </div>
        </form>
      )}
    </>
  );
}
