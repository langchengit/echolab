"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ElementPassword } from "@/components/auth/ElementPassword";
import { Button } from "@/components/ui/Button";
import { DictationButton } from "@/components/ui/DictationButton";
import { useBenchlog } from "@/context/BenchlogProvider";
import { ELEMENTS, ELEMENT_CODE_LENGTH } from "@/lib/elements";
import type { Criterion, Lab, LabClassView, LabCommand, ManagedCourseGroup } from "@/lib/labSchema";
import { DEMO_COURSES } from "@/services/sampleData";

type Submit = (command: LabCommand) => Promise<boolean>;
const text = (fields: FormData, name: string) => String(fields.get(name) ?? "");

export function LabSuite({ mode }: { mode: "student" | "professor" }) {
  const professor = mode === "professor";
  const { user, enrollments, addCourse, openCourse } = useBenchlog();
  const router = useRouter();
  const [courses, setCourses] = useState<LabClassView[]>([]);
  const [selected, setSelected] = useState("");
  const [password, setPassword] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(false);
  const query = `/api/lab-workspace?mode=${mode}`;
  const mutation = useRef(false);
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading || mutation.current) return;
      loading = true;
      const startedAt = revision.current;
      try {
        const response = await fetch(query, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load classes.");
        const payload = await response.json();
        if (!controller.signal.aborted && !mutation.current && startedAt === revision.current) {
          setCourses(payload.courses);
          setLoadError("");
        }
      } catch {
        if (!controller.signal.aborted) setLoadError("Could not load classes. EchoLab will retry.");
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = window.setInterval(load, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [query]);

  const submit: Submit = async (command) => {
    if (mutation.current) return false;
    mutation.current = true;
    revision.current++;
    setPending(true);
    setError("");
    try {
      const response = await fetch(query, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
      });
      const payload = await response.json();
      if (response.status === 404 && command.action === "joinClass" &&
          DEMO_COURSES.some((course) => course.code === command.code.trim().toUpperCase())) {
        const failure = addCourse(command.code, command.password);
        if (failure) throw new Error(failure);
        return true;
      }
      if (!response.ok) throw new Error(payload.error || "Could not save changes.");
      const updated: LabClassView = payload.course;
      setCourses((previous) => previous.some((course) => course.code === updated.code)
        ? previous.map((course) => course.code === updated.code ? updated : course)
        : [...previous, updated]);
      setSelected(updated.code);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save changes.");
      return false;
    } finally {
      mutation.current = false;
      setPending(false);
    }
  };

  async function addClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const code = text(fields, "code");
    const ok = await submit(professor
      ? { action: "createClass", code, name: text(fields, "name"), password }
      : { action: "joinClass", code, password });
    if (ok) { setPassword([]); setShowForm(false); }
  }

  const course = courses.find((item) => item.code === selected) ?? courses[0];
  return <section className="lab-sheet lab-list" aria-labelledby="workspace-title">
    {!professor && user.institution && <p className="muted">{user.institution}</p>}
    <h1 id="workspace-title">{professor ? "Professor dashboard" : "Your classes"}</h1>
    {loadError && <p role="status">{loadError}</p>}
    {error && <p className="err" role="alert">{error}</p>}
    <div className="class-grid">
      {!professor && enrollments.map((enrollment) => {
        const demo = DEMO_COURSES.find((item) => item.code === enrollment.code);
        if (!demo) return null;
        const mark = demo.students[user.email]?.mark;
        return <button key={`demo:${demo.code}`} type="button" className="card class-tile" onClick={() => {
          openCourse(demo.code);
          router.push(user.role === "teacher" ? "/class" : enrollment.group ? "/readings" : "/group");
        }}>
          <strong>{demo.name}<small className="muted">{demo.code}</small></strong>
          {user.role === "student" && <span className="class-mark" aria-label={mark == null ? "No mark yet" : `Mark so far ${mark}%`}>{mark == null ? "—" : `${mark}%`}</span>}
          <span className="class-instructor muted">{demo.instructor}</span>
        </button>;
      })}
      {courses.map((item) => <button key={item.code} type="button" className="card class-tile" onClick={() => setSelected(item.code)} aria-pressed={course?.code === item.code}>
        <strong>{item.name}<small className="muted">{item.code}</small></strong>
        {!professor && item.needsNewGroup && <span className="class-mark">Join a new group</span>}
        <span className="class-instructor muted">{item.instructor}</span>
      </button>)}
      <button type="button" className="card class-tile add-tile" aria-expanded={showForm} onClick={() => setShowForm((open) => !open)}>
        <span aria-hidden="true">+</span>{professor ? "Create class" : "Join a class"}
      </button>
    </div>
    {showForm && <form className="card enrollment-form" onSubmit={addClass}>
      <h2>{professor ? "Create class" : "Join a class"}</h2>
      {professor && <TextField name="name" label="Class name" />}
      <TextField name="code" label="Course code" />
      <ElementPassword value={password} onChange={setPassword} />
      <Button type="submit" variant="primary" disabled={pending || password.length !== ELEMENT_CODE_LENGTH}>{professor ? "Create class" : "Join class"}</Button>
    </form>}
    {course && <div key={course.code} aria-busy={pending}>
      {professor ? <ProfessorClass course={course} submit={submit} pending={pending} /> : <StudentClass course={course} submit={submit} />}
    </div>}
  </section>;
}

function TextField({ name, label, type = "text", required = true }: { name: string; label: string; type?: string; required?: boolean }) {
  return <label className="field">{label}<input name={name} type={type} required={required} maxLength={90} step={type === "number" ? "any" : undefined} /></label>;
}

function ActionForm({ title, button, act, children, disabled = false }: { title: string; button: string; act: (fields: FormData) => Promise<boolean>; children: ReactNode; disabled?: boolean }) {
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const form = event.currentTarget;
    setPending(true);
    try {
      if (await act(new FormData(form))) form.reset();
    } finally {
      setPending(false);
    }
  }
  return <form className="card enrollment-form" onSubmit={submit}>
    <h3>{title}</h3>{children}<Button type="submit" disabled={pending || disabled}>{button}</Button>
  </form>;
}

function ProfessorClass({ course, submit, pending }: { course: LabClassView; submit: Submit; pending: boolean }) {
  const { code } = course;
  return <div className="lab-list">
    <h2>{course.name}</h2>
    <p>Course password <strong>{course.password?.join(" · ")}</strong></p>
    <WarningList course={course} visual audio />
    <div className="lab-grid">
      <ActionForm title="Class managers" button="Add manager" act={(fields) => submit({ action: "inviteManager", code, email: text(fields, "email") })}>
        <ul>{course.managers?.map((email) => <li key={email}>{email}</li>)}</ul>
        <TextField name="email" type="email" label="Professor’s account email" />
      </ActionForm>
      <section className="card enrollment-form">
        <h3>Groups</h3>
        {course.groups.map((group) => "accessCode" in group && <GroupRoster key={group.id} group={group} pending={pending}
          remove={(email) => submit({ action: "removeGroupMember", code, groupId: group.id, email })} />)}
        <ActionForm title="New group" button="Create group" act={(fields) => submit({ action: "createGroup", code, name: text(fields, "name") })}>
          <TextField name="name" label="Group name" />
        </ActionForm>
      </section>
      <ActionForm title="Student warnings" button="Save preferences" act={(fields) => submit({ action: "warnings", code, visual: fields.has("visual"), audio: fields.has("audio") })}>
        <label className="check"><input type="checkbox" name="visual" defaultChecked={course.warnings.visual} />Visual warnings</label>
        <label className="check"><input type="checkbox" name="audio" defaultChecked={course.warnings.audio} />Audio warnings</label>
      </ActionForm>
    </div>
    <LabBuilder code={code} submit={submit} />
    <section className="card enrollment-form">
      <h3>Labs and student contributions</h3>
      {course.labs.length === 0 && <p className="muted">Create a lab to start collecting readings.</p>}
      {course.labs.map((lab) => <details key={lab.id} open>
        <summary>{lab.name}</summary>
        <ul className="lab-list">{lab.criteria.map((rule) => <li key={JSON.stringify([rule.checkpoint, rule.metric])}>
          {rule.checkpoint} · {rule.metric}{rule.unit && ` (${rule.unit})`}{rule.min !== undefined && ` · Min ${rule.min}`}{rule.max !== undefined && ` · Max ${rule.max}`}
        </li>)}</ul>
        <Contributions course={course} lab={lab} />
      </details>)}
    </section>
  </div>;
}

function LabBuilder({ code, submit }: { code: string; submit: Submit }) {
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [checkpoints, setCheckpoints] = useState("");
  const [metric, setMetric] = useState("");
  const [localError, setLocalError] = useState("");

  async function addField(fields: FormData) {
    const unit = text(fields, "unit").trim();
    const min = text(fields, "min");
    const max = text(fields, "max");
    const type: Criterion["type"] = text(fields, "type") === "number" ? "number" : "text";
    const labels = checkpoints.split(/\s*(?:,|;|\band\b)\s*/i).map((label) => label.trim().replace(/[.!]$/, "")).filter(Boolean);
    if (!labels.length || !metric.trim()) { setLocalError("Enter a checkpoint and a field name."); return false; }
    if ((type === "text" && (min || max)) || (min && max && Number(min) > Number(max))) {
      setLocalError("Set a valid numeric range for a number field."); return false;
    }
    setLocalError("");
    setCriteria((previous) => [...previous, ...labels.map((checkpoint) => ({
      checkpoint, metric: metric.trim(), type, unit, min: min ? Number(min) : undefined, max: max ? Number(max) : undefined,
    }))]);
    setCheckpoints("");
    setMetric("");
    return true;
  }

  return <div className="lab-grid">
    <ActionForm title="Define a lab field" button="Add field" act={addField}>
      <label className="field">Checkpoints<input type="text" required value={checkpoints} onChange={(event) => setCheckpoints(event.target.value)} placeholder="10 minutes, 20 minutes, 30 minutes" /></label>
      <DictationButton label="Dictate checkpoints" onTranscript={setCheckpoints} />
      <label className="field">Field name<input type="text" required value={metric} onChange={(event) => setMetric(event.target.value)} placeholder="Density" /></label>
      <DictationButton label="Dictate field name" onTranscript={setMetric} />
      <label className="field">Data type<select name="type"><option value="number">Number</option><option value="text">Text</option></select></label>
      <TextField name="unit" label="Unit" required={false} />
      <div className="row"><TextField name="min" label="Expected minimum" type="number" required={false} /><TextField name="max" label="Expected maximum" type="number" required={false} /></div>
      {localError && <p className="err" role="alert">{localError}</p>}
    </ActionForm>
    <ActionForm title="Create lab" button="Publish lab" act={async (fields) => {
      if (!criteria.length) { setLocalError("Add at least one field before publishing."); return false; }
      const success = await submit({ action: "createLab", code, name: text(fields, "name"), criteria });
      if (success) setCriteria([]);
      return success;
    }}>
      <TextField name="name" label="Lab name" />
      <ul className="lab-list">{criteria.map((rule, index) => <li className="row" key={index}>
        <span>{rule.checkpoint} · {rule.metric}{rule.unit && ` (${rule.unit})`}</span>
        <Button size="sm" onClick={() => setCriteria((previous) => previous.filter((_, item) => item !== index))}>Remove</Button>
      </li>)}</ul>
    </ActionForm>
  </div>;
}

function GroupCode({ code }: { code: string[] | string }) {
  if (typeof code === "string") return <strong>{code}</strong>;
  return <span className="group-code" role="group" aria-label={`Group code ${code.join(", ")}`}>
    {code.map((symbol, index) => {
      const element = ELEMENTS.find((item) => item.symbol === symbol);
      return <span key={index} className="el" data-cat={element?.cat} title={element?.name} aria-hidden="true">
        <small>{element?.n}</small><b>{symbol}</b>
      </span>;
    })}
  </span>;
}

function GroupRoster({ group, pending, remove }: { group: ManagedCourseGroup; pending: boolean; remove: (email: string) => Promise<boolean> }) {
  const heading = `group-${group.id}`;
  const scrollable = group.members.length > 5;
  return <section className="group-roster" aria-labelledby={heading}>
    <div className="group-roster-header">
      <h4 id={heading}>{group.name}</h4>
      <GroupCode code={group.accessCode} />
    </div>
    {group.members.length ? (
      <ul className="group-members" aria-label={`Members of ${group.name}`} tabIndex={scrollable ? 0 : undefined}>
        {group.members.map((member) => <li key={member.email}>
          <span title={member.email}>{member.name}</span>
          <Button size="sm" disabled={pending} aria-label={`Remove ${member.name} from ${group.name}`} onClick={() => void remove(member.email)}>
            Remove
          </Button>
        </li>)}
      </ul>
    ) : <p className="note">No members yet.</p>}
  </section>;
}

function JoinGroup({ course, submit }: { course: LabClassView; submit: Submit }) {
  const [groupCode, setGroupCode] = useState<string[]>([]);
  const join = (code: string[] | string) => submit({ action: "joinGroup", code: course.code, groupCode: code });
  return <>
    {course.needsNewGroup && <p className="lab-warning" role="status">You were removed from your group. Enter a code to join another group.</p>}
    <ActionForm title="Join your lab group" button="Join group" act={() => join(groupCode)} disabled={groupCode.length !== ELEMENT_CODE_LENGTH}>
      <ElementPassword label="Group code from your instructor" value={groupCode} onChange={setGroupCode} />
    </ActionForm>
    {course.hasLegacyGroupCodes && <details>
      <summary>Enter an older group code</summary>
      <ActionForm title="Original group code" button="Join group" act={(fields) => join(text(fields, "groupCode"))}>
        <TextField name="groupCode" label="Group code from your instructor" />
      </ActionForm>
    </details>}
  </>;
}

function StudentClass({ course, submit }: { course: LabClassView; submit: Submit }) {
  return <div className="lab-list">
    <h2>{course.name}</h2>
    {!course.groupId ? <JoinGroup course={course} submit={submit} /> : <>
      <p>{course.groups.find((group) => group.id === course.groupId)?.name}</p>
      <WarningList course={course} visual={course.warnings.visual} audio={course.warnings.audio} />
      {course.labs.length === 0 && <p className="muted">Your instructor has not published a lab yet.</p>}
      {course.labs.map((lab) => <StudentLab key={lab.id} course={course} lab={lab} submit={submit} />)}
    </>}
  </div>;
}

function StudentLab({ course, lab, submit }: { course: LabClassView; lab: Lab; submit: Submit }) {
  const checkpoints = [...new Set(lab.criteria.map((rule) => rule.checkpoint))];
  const [checkpoint, setCheckpoint] = useState(checkpoints[0]);
  const rules = lab.criteria.filter((rule) => rule.checkpoint === checkpoint);
  return <details className="card enrollment-form" open>
    <summary>{lab.name}</summary>
    <label className="field">Checkpoint<select value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)}>
      {checkpoints.map((label) => <option key={label}>{label}</option>)}
    </select></label>
    <ActionForm key={checkpoint} title="Record reading" button="Save reading" act={(fields) => submit({
      action: "contribute", code: course.code, labId: lab.id, checkpoint,
      values: Object.fromEntries(rules.map((rule, index) => {
        const value = text(fields, String(index));
        return [rule.metric, rule.type === "number" && value.trim() ? Number(value) : value.trim()];
      })),
    })}>
      {rules.map((rule, index) => <TextField key={rule.metric} name={String(index)} label={rule.unit ? `${rule.metric} (${rule.unit})` : rule.metric} type={rule.type === "number" ? "number" : "text"} />)}
    </ActionForm>
    <Contributions course={course} lab={lab} />
  </details>;
}

function Contributions({ course, lab }: { course: LabClassView; lab: Lab }) {
  const entries = course.contributions.filter((entry) => entry.labId === lab.id);
  if (!entries.length) return <p className="muted">No contributions yet.</p>;
  return <ul className="lab-list">{[...entries].reverse().map((entry) => <li key={entry.id}>
    <strong>{entry.checkpoint}</strong> · {course.groups.find((group) => group.id === entry.groupId)?.name} · {entry.student}
    <div>{Object.entries(entry.values).map(([name, value]) => `${name}: ${value}`).join(" · ")}</div>
    <time className="note" dateTime={entry.savedAt}>{new Date(entry.savedAt).toLocaleString()}</time>
  </li>)}</ul>;
}

function WarningList({ course, visual, audio }: { course: LabClassView; visual: boolean; audio: boolean }) {
  const warnings = useMemo(() => course.contributions.flatMap((entry) => entry.warnings), [course.contributions]);
  const seen = useRef(new Set<string>());
  const [enabled, setEnabled] = useState(false);
  const [audioError, setAudioError] = useState("");

  useEffect(() => {
    if (!enabled || !audio || !("speechSynthesis" in window)) return;
    for (const warning of warnings) {
      if (seen.current.has(warning.id)) continue;
      seen.current.add(warning.id);
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(warning.text));
    }
  }, [enabled, audio, warnings]);

  if (!visual && !audio) return null;
  return <section className="card enrollment-form">
    <h3>Range warnings</h3>
    {audio && <Button size="sm" aria-pressed={enabled} onClick={() => {
      if (!("speechSynthesis" in window)) { setAudioError("Audio warnings are unavailable in this browser."); return; }
      if (enabled) window.speechSynthesis.cancel();
      else {
        warnings.forEach((warning) => seen.current.add(warning.id));
        window.speechSynthesis.speak(new SpeechSynthesisUtterance("Audio warnings enabled."));
      }
      setEnabled(!enabled);
    }}>{enabled ? "Mute audio warnings" : "Enable audio warnings"}</Button>}
    {audioError && <p role="status">{audioError}</p>}
    {visual && <div aria-live="polite">
      {warnings.length === 0 ? <p className="muted">No readings outside the expected range.</p> :
        <ul className="lab-list">{[...warnings].reverse().map((warning) => <li key={warning.id} className="lab-warning">{warning.text}</li>)}</ul>}
    </div>}
  </section>;
}
