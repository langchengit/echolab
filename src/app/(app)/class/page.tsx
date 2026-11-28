"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Entry, GroupId } from "@/types";
import { useBenchlog, useCurrentUser } from "@/context/BenchlogProvider";
import { EXPECTED_PER_GROUP } from "@/lib/config";
import { groupMedian, groupOf, isLive, needsCheck } from "@/lib/readings";
import { assignedGroup, DEMO_COURSES, DEMO_USERS, GROUPS, GROUP_PASSWORDS, saveGroupAssignment } from "@/services/sampleData";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

/** Teacher overview: progress per group and the review queue. */
export default function ClassPage() {
  const user = useCurrentUser();
  const { activeCode, entries, setGroup, setStatus, showToast } = useBenchlog();
  const router = useRouter();

  useEffect(() => {
    if (user.role !== "teacher") router.replace("/readings");
  }, [user.role, router]);
  if (user.role !== "teacher") return null;
  const course = DEMO_COURSES.find((course) => course.code === activeCode);
  if (!course) return null;

  const open = entries.filter((e) => needsCheck(entries, e));
  const total = entries.filter(isLive).length;
  const done = GROUPS.filter((g) => entries.filter((e) => e.g === g.id && isLive(e)).length >= EXPECTED_PER_GROUP).length;

  function review(e: Entry, keep: boolean) {
    setStatus(e.id, keep ? "kept" : "asked");
    showToast(keep ? `Kept ${groupOf(e.g).name} S${e.s}` : `Asked ${groupOf(e.g).name} to re-measure S${e.s}`);
  }

  return (
    <>
      <div>
        <div className="muted">{course.name} · Absorbance run</div>
        <h1>
          {open.length
            ? `${open.length} reading${open.length > 1 ? "s" : ""} need${open.length > 1 ? "" : "s"} your review`
            : "Every flagged reading has been reviewed"}
        </h1>
      </div>

      <GroupAssignments key={course.code} code={course.code} emails={Object.keys(course.students)} />

      <div className="stats">
        <Stat label="Readings logged" value={total} of={EXPECTED_PER_GROUP * GROUPS.length} />
        <Stat label="Groups finished" value={done} of={GROUPS.length} />
        <Stat label="Waiting for review" value={open.length} warn={open.length > 0} />
      </div>

      <div className="card scroll">
        <table>
          <thead>
            <tr>
              <th>Group</th><th>Members</th><th>Progress</th><th className="r">To check</th><th>Last entry</th><th />
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((g) => {
              const es = entries.filter((e) => e.g === g.id && isLive(e));
              const flagged = es.filter((e) => needsCheck(entries, e)).length;
              const last = es.reduce<Entry | undefined>((a, b) => (!a || b.id > a.id ? b : a), undefined);
              return (
                <tr key={g.id}>
                  <td style={{ fontWeight: 500 }}>{g.name}</td>
                  <td>{Object.keys(course.students).filter((email) => assignedGroup(course.code, email) === g.id).map((email) => DEMO_USERS.find((account) => account.email === email)?.name).join(", ") || "—"}</td>
                  <td>
                    <span className="row" style={{ flexWrap: "nowrap", gap: 10 }}>
                      <span className="prog"><i style={{ width: `${(es.length / EXPECTED_PER_GROUP) * 100}%` }} /></span>
                      <span className="num">{es.length}/{EXPECTED_PER_GROUP}</span>
                    </span>
                  </td>
                  <td className="r">
                    {flagged ? (
                      <span className="tag warn"><Icon name="alert" />{flagged}</span>
                    ) : (
                      <span className="muted">0</span>
                    )}
                  </td>
                  <td className="num">{last?.t ?? "–"}</td>
                  <td>
                    <Button size="sm" onClick={() => { setGroup(g.id); router.push("/readings"); }}>
                      Open readings
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>Review queue</h2>
      <div className="card scroll">
        <table>
          <thead>
            <tr>
              <th>Group</th><th>Sample</th><th>Timepoint</th><th className="r">Reading</th><th className="r">Group median</th><th />
            </tr>
          </thead>
          <tbody>
            {open.length ? (
              open.map((e) => (
                <tr key={e.id} className="warn">
                  <td>{groupOf(e.g).name}</td>
                  <td>S{e.s}</td>
                  <td>{e.tp} min</td>
                  <td className="r num" style={{ color: "var(--warn-ink)", fontWeight: 500 }}>{e.v.toFixed(2)}</td>
                  <td className="r num">{groupMedian(entries, e.g, e.tp).toFixed(2)}</td>
                  <td>
                    <span className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                      <Button size="sm" onClick={() => review(e, true)}>Keep</Button>
                      <Button size="sm" onClick={() => review(e, false)}>Ask to re-measure</Button>
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="muted" style={{ padding: 24, textAlign: "center" }}>
                  Nothing waiting. New flags show up here as students log.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="note">Sample class data. Students only see their own group’s readings.</p>
    </>
  );
}

function GroupAssignments({ code, emails }: { code: string; emails: string[] }) {
  const { showToast } = useBenchlog();
  const [assignments, setAssignments] = useState(() => Object.fromEntries(emails.map((email) => [email, assignedGroup(code, email)])));

  function changeGroup(email: string, group: GroupId) {
    try {
      saveGroupAssignment(code, email, group);
      setAssignments((current) => ({ ...current, [email]: group }));
      showToast(`Assigned to ${groupOf(group).name}`);
    } catch {
      showToast("Could not save the group assignment in this browser.");
    }
  }

  return (
    <section className="card enrollment-form">
      <h2>Assign groups</h2>
      <div className="row">
        {emails.map((email) => (
          <label className="field" key={email}>
            {DEMO_USERS.find((account) => account.email === email)?.name ?? email}
            <select value={assignments[email]} onChange={(event) => changeGroup(email, event.target.value as GroupId)}>
              {GROUPS.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      {GROUPS.map((group) => <p key={group.id} className="note">{group.name} password · {GROUP_PASSWORDS[group.id].join(" · ")}</p>)}
    </section>
  );
}

function Stat({ label, value, of, warn }: { label: string; value: number; of?: number; warn?: boolean }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <b className="num" style={warn ? { color: "var(--warn-ink)" } : undefined}>
        {value}
        {of != null && <span className="muted" style={{ fontSize: 15 }}> / {of}</span>}
      </b>
    </div>
  );
}
