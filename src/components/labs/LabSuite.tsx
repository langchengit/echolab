"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ElementPassword } from "@/components/auth/ElementPassword";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PivotChart } from "@/components/charts/PivotChart";
import { useBenchlog } from "@/context/BenchlogProvider";
import { ELEMENTS, ELEMENT_CODE_LENGTH } from "@/lib/elements";
import type { Criterion, Lab, LabClassView, LabCommand, ManagedCourseGroup } from "@/lib/labSchema";
import { DEMO_COURSES } from "@/services/sampleData";

type Submit = (command: LabCommand) => Promise<boolean>;
const text = (fields: FormData, name: string) => String(fields.get(name) ?? "");

export function LabSuite({ mode, courseCode, labId }: { mode: "student" | "professor"; courseCode?: string; labId?: string }) {
  const professor = mode === "professor";
  const { user, enrollments, addCourse, openCourse } = useBenchlog();
  const router = useRouter();
  const [courses, setCourses] = useState<LabClassView[] | null>(null);
  const [password, setPassword] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(false);
  const classesPath = professor ? "/professor" : "/classes";
  const classPath = `${classesPath}/${encodeURIComponent(courseCode ?? "")}`;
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
      if (!response.ok) {
        if (payload.error?.startsWith("Invalid discriminator value")) {
          throw new Error("The lab server is running an older version. Restart it with the current app and try again.");
        }
        throw new Error(payload.error || "Could not save changes.");
      }
      const updated: LabClassView = payload.course;
      setCourses((previous) => previous?.some((course) => course.code === updated.code)
        ? previous.map((course) => course.code === updated.code ? updated : course)
        : [...(previous ?? []), updated]);
      if (command.action === "createClass" || command.action === "joinClass") {
        router.push(`${classesPath}/${encodeURIComponent(updated.code)}`);
      }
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

  if (courseCode) {
    const course = courses?.find((item) => item.code === courseCode.toUpperCase());
    const lab = course?.labs.find((item) => item.id === labId);
    const setup = professor && (labId === "new" || lab?.published === false);
    const title = setup ? (lab ? "Edit lab setup" : "Set up lab") : lab?.name ?? course?.name ?? courseCode;
    return <section className="lab-sheet lab-list" aria-labelledby="workspace-title" aria-busy={pending}>
      {labId && <Link className="page-back" href={classPath}>{course?.name ?? courseCode}</Link>}
      <h1 id="workspace-title">{title}</h1>
      {professor && course && !labId && <p className="muted">{course.code}</p>}
      {loadError && <p role="status">{loadError}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      {!courses && !loadError && <p role="status">Loading class…</p>}
      {courses && !course && <p>This class is unavailable.</p>}
      {course && !labId && (professor
        ? <ProfessorClass course={course} classPath={classPath} submit={submit} pending={pending} />
        : <StudentClass course={course} classPath={classPath} submit={submit} />)}
      {course && labId && (setup
        ? <LabBuilder key={labId} code={course.code} lab={lab} submit={submit} classPath={classPath} done={() => router.push(classPath)} />
        : lab
          ? <>
            {lab.weight !== undefined && <p>Lab weight {lab.weight}%</p>}
            {professor ? <ProfessorLab course={course} lab={lab} /> : course.groupId
              ? <><VoiceLabConnection key={`voice:${lab.id}`} code={course.code} labId={lab.id} /><WarningList course={course} visual={course.warnings.visual} audio={course.warnings.audio} /><StudentLab key={lab.id} course={course} lab={lab} submit={submit} /></>
              : <JoinGroup course={course} submit={submit} />}
          </>
          : <p>This lab is unavailable.</p>)}
    </section>;
  }

  return <section className="lab-sheet lab-list" aria-labelledby="workspace-title">
    {!professor && user.institution && <p className="muted">{user.institution}</p>}
    <h1 id="workspace-title">Your classes</h1>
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
      {courses?.map((item) => <Link key={item.code} className="card class-tile" href={`${classesPath}/${encodeURIComponent(item.code)}`}>
        <strong>{item.name}<small className="muted">{item.code}</small></strong>
        {!professor && item.needsNewGroup && <span className="class-mark">Join a new group</span>}
        <span className="class-instructor muted">{item.instructor}</span>
      </Link>)}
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
  </section>;
}

function TextField({ name, label, type = "text", required = true, defaultValue, maxLength = 90, min, max }: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string;
  maxLength?: number; min?: number; max?: number;
}) {
  return <label className="field">{label}<input name={name} type={type} required={required} defaultValue={defaultValue} maxLength={maxLength} min={min} max={max} step={type === "number" ? "any" : undefined} /></label>;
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

function ProfessorClass({ course, classPath, submit, pending }: { course: LabClassView; classPath: string; submit: Submit; pending: boolean }) {
  const { code } = course;
  return <div className="lab-list">
    <p>Course password <strong>{course.password?.join(" · ")}</strong></p>
    <section className="card enrollment-form">
      <h2>Labs</h2>
      <Link className="btn primary lab-link" href={`${classPath}/labs/new`}>Set up lab</Link>
      {course.labs.length === 0 && <p className="muted">Create a lab to start collecting readings.</p>}
      {course.labs.map((lab) => <div className="row" key={lab.id}>
        <Link href={`${classPath}/labs/${lab.id}`}>{lab.name}</Link>
        {lab.weight !== undefined && <span className="muted">{lab.weight}%</span>}
        <span className="muted">{lab.published === false ? "Draft" : "Published"}</span>
        {lab.published === false && <Button size="sm" disabled={pending} onClick={() => void submit({ action: "publishLab", code, labId: lab.id })}>Publish lab</Button>}
      </div>)}
    </section>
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
  </div>;
}

function ProfessorLab({ course, lab }: { course: LabClassView; lab: Lab }) {
  return <section className="card enrollment-form">
    <h2>Lab fields</h2>
    <ul className="lab-list">{lab.criteria.map((rule) => <li key={JSON.stringify([rule.checkpoint, rule.metric])}>
      {rule.checkpoint} · {rule.metric}{rule.unit && ` (${rule.unit})`}{rule.min !== undefined && ` · Min ${rule.min}`}{rule.max !== undefined && ` · Max ${rule.max}`}
    </li>)}</ul>
    <h2>Student contributions</h2>
    <Contributions course={course} lab={lab} />
  </section>;
}

function LabBuilder({ code, lab, submit, classPath, done }: {
  code: string; lab?: Lab; submit: Submit; classPath: string; done: () => void;
}) {
  const [criteria, setCriteria] = useState<Criterion[]>(lab?.criteria ?? []);
  const [editingField, setEditingField] = useState<"new" | number | null>(null);
  const [localError, setLocalError] = useState("");

  return <div className="lab-setup lab-list">
    <ActionForm title="Lab details" button="Save draft" disabled={editingField !== null} act={async (fields) => {
      if (!criteria.length) { setLocalError("Add at least one field before saving."); return false; }
      const details = { code, name: text(fields, "name"), weight: Number(text(fields, "weight")), criteria };
      const success = await submit(lab
        ? { action: "updateLab", labId: lab.id, ...details }
        : { action: "createLab", ...details });
      if (success) done();
      return success;
    }}>
      <TextField name="name" label="Lab name" defaultValue={lab?.name} />
      <TextField name="weight" label="Lab weight (%)" type="number" min={0} max={100} defaultValue={lab?.weight?.toString()} />
      <h3>Lab fields</h3>
      <ul className="lab-list">{criteria.map((rule, index) => <li className="row" key={JSON.stringify([rule.checkpoint, rule.metric])}>
        <span>{rule.checkpoint} · {rule.metric}{rule.unit && ` (${rule.unit})`}</span>
        <Button size="sm" onClick={() => setEditingField(index)}>Edit field</Button>
        <Button size="sm" onClick={() => setCriteria((previous) => previous.filter((_, item) => item !== index))}>Remove</Button>
      </li>)}</ul>
      <Button disabled={editingField !== null} onClick={() => setEditingField("new")}>Add field</Button>
      {localError && <p className="err" role="alert">{localError}</p>}
    </ActionForm>
    {editingField !== null && <LabFieldForm key={editingField} initial={typeof editingField === "number" ? criteria[editingField] : undefined}
      otherFields={criteria.filter((_, index) => index !== editingField)}
      close={() => setEditingField(null)} save={(fields) => {
        setCriteria((previous) => typeof editingField === "number"
          ? [...previous.slice(0, editingField), ...fields, ...previous.slice(editingField + 1)]
          : [...previous, ...fields]);
        setLocalError("");
        setEditingField(null);
      }} />}
    <Link className="page-back" href={classPath}>Cancel setup</Link>
  </div>;
}

function LabFieldForm({ initial, otherFields, close, save }: {
  initial?: Criterion; otherFields: Criterion[]; close: () => void; save: (fields: Criterion[]) => void;
}) {
  const [error, setError] = useState("");
  const [type, setType] = useState<Criterion["type"]>(initial?.type ?? "number");
  async function saveField(fields: FormData) {
    const unit = text(fields, "unit").trim();
    const min = text(fields, "min");
    const max = text(fields, "max");
    const metric = text(fields, "metric").trim();
    const checkpoints = text(fields, "checkpoints").split(/\s*[,;]\s*/).map((label) => label.trim()).filter(Boolean);
    const labels = [...new Set(checkpoints)];
    if (!labels.length || !metric) { setError("Enter a checkpoint and a field name."); return false; }
    if (labels.some((label) => label.length > 90) || metric.length > 90 || unit.length > 30) {
      setError("Use up to 90 characters for each checkpoint and field name, and 30 for the unit."); return false;
    }
    if (min && max && Number(min) > Number(max)) {
      setError("Minimum must be at most the maximum."); return false;
    }
    if (otherFields.length + labels.length > 60) { setError("A lab can have up to 60 fields."); return false; }
    if (labels.some((checkpoint) => otherFields.some((rule) => rule.checkpoint === checkpoint && rule.metric === metric))) {
      setError("A checkpoint cannot have two fields with the same name."); return false;
    }
    save(labels.map((checkpoint) => ({
      checkpoint, metric, type, unit, min: min ? Number(min) : undefined, max: max ? Number(max) : undefined,
    })));
    return true;
  }
  return <ActionForm title={initial ? "Edit lab field" : "Add lab field"} button="Save field" act={saveField}>
      <TextField name="checkpoints" label="Checkpoints (comma-separated)" defaultValue={initial?.checkpoint} maxLength={5460} />
      <TextField name="metric" label="Field name" defaultValue={initial?.metric} />
      <label className="field">Data type<select value={type} onChange={(event) => setType(event.target.value === "text" ? "text" : "number")}><option value="number">Number</option><option value="text">Text</option></select></label>
      <TextField name="unit" label="Unit" defaultValue={initial?.unit} maxLength={30} required={false} />
      {type === "number" && <div className="row">
        <TextField name="min" label="Expected minimum" type="number" defaultValue={initial?.min?.toString()} required={false} />
        <TextField name="max" label="Expected maximum" type="number" defaultValue={initial?.max?.toString()} required={false} />
      </div>}
      {error && <p className="err" role="alert">{error}</p>}
      <Button onClick={close}>Cancel field</Button>
  </ActionForm>;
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
  const { members } = group;
  return <section className="group-roster" aria-labelledby={heading}>
    <div className="group-roster-header">
      <h4 id={heading}>{group.name}</h4>
      <GroupCode code={group.accessCode} />
    </div>
    {members?.length ? (
      <ul className="group-members" aria-label={`Members of ${group.name}`} tabIndex={members.length > 5 ? 0 : undefined}>
        {members.map((member) => <li key={member.email}>
          <span title={member.email}>{member.name}</span>
          <Button size="sm" className="group-remove" disabled={pending} aria-label={`Remove ${member.name} from ${group.name}`} onClick={() => void remove(member.email)}>
            <Icon name="trash" />
          </Button>
        </li>)}
      </ul>
    ) : <p className="note">{members ? "No members yet." : "Group roster unavailable."}</p>}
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

function StudentClass({ course, classPath, submit }: { course: LabClassView; classPath: string; submit: Submit }) {
  return <div className="lab-list">
    {!course.groupId ? <JoinGroup course={course} submit={submit} /> : <>
      <p>{course.groups.find((group) => group.id === course.groupId)?.name}</p>
      <WarningList course={course} visual={course.warnings.visual} audio={course.warnings.audio} />
      {course.labs.length === 0 && <p className="muted">Your instructor has not published a lab yet.</p>}
      <ul className="class-grid student-labs">{course.labs.map((lab) => <li key={lab.id}>
        <Link className="card student-lab-tile" href={`${classPath}/labs/${lab.id}`}>
          <span><strong>{lab.name}</strong>{lab.weight !== undefined && <small className="muted">{lab.weight}% of course grade</small>}</span>
          <span className="student-lab-arrow" aria-hidden="true">→</span>
        </Link>
      </li>)}</ul>
    </>}
  </div>;
}

async function updateVoiceLab(code: string, labId: string, action: "connect" | "select" | "disconnect", signal?: AbortSignal) {
  const response = await fetch("/api/voice-lab", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, code, labId }), signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : `Could not update VoiceOS (HTTP ${response.status}).`);
  }
  if (typeof data?.connected !== "boolean" || (action === "connect" && typeof data.token !== "string")) {
    throw new Error("VoiceOS returned an incomplete response. Reload the lab and try again.");
  }
  return data as { connected: boolean; token?: string };
}

function VoiceLabConnection({ code, labId }: { code: string; labId: string }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void updateVoiceLab(code, labId, "select", controller.signal)
      .then((data) => setConnected(data.connected))
      .catch((error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [code, labId]);

  async function change(action: "connect" | "disconnect") {
    setPending(true);
    setError("");
    try {
      const data = await updateVoiceLab(code, labId, action);
      setConnected(data.connected);
      setToken(data.token ?? "");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update VoiceOS.");
    } finally {
      setPending(false);
    }
  }

  return <details className="card enrollment-form" open={token ? true : undefined}>
    <summary>VoiceOS</summary>
    {connected && <p>Say “Echo, log this data” in VoiceOS Agent Mode.</p>}
    {connected === false && <p>Generate a connection key to link your VoiceOS custom command.</p>}
    <div className="row">
      <Button size="sm" disabled={pending || (connected === null && !error)} onClick={() => void change("connect")}>{connected ? "Replace connection key" : "Generate connection key"}</Button>
      {connected && <Button size="sm" disabled={pending} onClick={() => void change("disconnect")}>Disconnect</Button>}
    </div>
    {token && <label className="field">Copy this key to ECHOLAB_VOICE_TOKEN on your VoiceOS computer
      <input readOnly value={token} onFocus={(event) => event.currentTarget.select()} />
    </label>}
    {error && <p className="err" role="alert">{error}</p>}
  </details>;
}

function StudentLab({ course, lab, submit }: { course: LabClassView; lab: Lab; submit: Submit }) {
  const checkpoints = [...new Set(lab.criteria.map((rule) => rule.checkpoint))];
  const [checkpoint, setCheckpoint] = useState(checkpoints[0]);
  const rules = lab.criteria.filter((rule) => rule.checkpoint === checkpoint);
  return <section className="card enrollment-form">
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
      {rules.map((rule, index) => <TextField key={rule.metric} name={String(index)} label={rule.unit ? `${rule.metric} (${rule.unit})` : rule.metric} type={rule.type === "number" ? "number" : "text"} maxLength={500} />)}
    </ActionForm>
    <Contributions course={course} lab={lab} />
  </section>;
}

function Contributions({ course, lab }: { course: LabClassView; lab: Lab }) {
  const entries = course.contributions.filter((entry) => entry.labId === lab.id);
  if (!entries.length) return <p className="muted">No contributions yet.</p>;
  return <><LabGraph lab={lab} entries={entries} /><ul className="lab-list">{[...entries].reverse().map((entry) => <li key={entry.id}>
    <strong>{entry.checkpoint}</strong> · {course.groups.find((group) => group.id === entry.groupId)?.name} · {entry.student}
    <div>{Object.entries(entry.values).map(([name, value]) => `${name}: ${value}`).join(" · ")}</div>
    <time className="note" dateTime={entry.savedAt}>{new Date(entry.savedAt).toLocaleString()}</time>
  </li>)}</ul></>;
}

function LabGraph({ lab, entries }: { lab: Lab; entries: LabClassView["contributions"] }) {
  const [selected, setSelected] = useState("");
  const fields = new Map(lab.criteria.filter((rule) => rule.type === "number").map((rule) => [JSON.stringify([rule.metric, rule.unit]), rule]));
  const key = fields.has(selected) ? selected : fields.keys().next().value;
  if (!key) return null;
  const { metric, unit } = fields.get(key)!;
  const label = unit ? `${metric} (${unit})` : metric;
  const categories = lab.criteria.filter((rule) => rule.type === "number" && rule.metric === metric && rule.unit === unit)
    .map(({ checkpoint }) => ({ key: checkpoint, label: checkpoint }));
  const readings = new Map<string, { mean: number; count: number }>();
  for (const entry of entries) {
    const value = entry.values[metric];
    if (typeof value !== "number") continue;
    const current = readings.get(entry.checkpoint) ?? { mean: 0, count: 0 };
    const count = current.count + 1;
    readings.set(entry.checkpoint, { mean: current.mean * (current.count / count) + value / count, count });
  }
  const cells = categories.map((category) => {
    const reading = readings.get(category.key);
    return reading ? { v: reading.mean, n: reading.count, flag: false } : null;
  });
  return <details className="lab-list">
    <summary>Graph readings</summary>
    <label className="field">Measurement<select value={key} onChange={(event) => setSelected(event.target.value)}>
      {[...fields].map(([id, rule]) => <option key={id} value={id}>{rule.metric}{rule.unit && ` (${rule.unit})`}</option>)}
    </select></label>
    {cells.some(Boolean) ? <PivotChart kind="bar" labels={false} label={`Average ${label} by checkpoint`}
      pivot={{ categories, agg: "mean", yLabel: label, series: [{ key, name: label, color: "var(--s1)", cells }] }} />
      : <p className="muted">No numeric readings for this measurement yet.</p>}
  </details>;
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
