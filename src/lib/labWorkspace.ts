import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { ELEMENTS, ELEMENT_CODE_LENGTH } from "./elements.ts";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { checkContribution, type Contribution, type CourseGroup, type Lab, type LabClassView, type LabCommand } from "./labSchema.ts";
import type { WorkspaceMode } from "../types";

interface Course {
  code: string;
  name: string;
  instructor: string;
  password: string[];
  managers: string[];
  students: { email: string; name?: string; groupId?: string; removedFromGroupId?: string }[];
  groups: CourseGroup[];
  labs: Lab[];
  contributions: Contribution[];
  warnings: { visual: boolean; audio: boolean };
}

export interface LabActor { email: string; name: string }

function groupCodeKey(code: CourseGroup["accessCode"]) {
  return typeof code === "string" ? code : code.join(" ");
}

export class WorkspaceError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function database() {
  const path = process.env.ECHOLAB_WORKSPACE_DB ?? join(process.cwd(), ".benchlog", "workspace.sqlite");
  mkdirSync(/* turbopackIgnore: true */ dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS courses (code TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS workspace_sessions (id TEXT PRIMARY KEY, mode TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS voice_connections (
      email TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, code TEXT NOT NULL, lab_id TEXT NOT NULL
    )`);
  return db;
}

export function getWorkspaceMode(sessionId: unknown): WorkspaceMode {
  if (typeof sessionId !== "string") return "student";
  const db = database();
  try {
    return db.prepare("SELECT mode FROM workspace_sessions WHERE id = ?").get(sessionId)?.mode === "professor"
      ? "professor" : "student";
  } finally {
    db.close();
  }
}

export function rememberWorkspaceMode(sessionId: string, mode: WorkspaceMode) {
  const db = database();
  try {
    db.prepare("INSERT INTO workspace_sessions (id, mode) VALUES (?, ?)").run(sessionId, mode);
  } finally {
    db.close();
  }
}

export function forgetWorkspaceMode(sessionId: unknown) {
  if (typeof sessionId !== "string") return;
  const db = database();
  try {
    db.prepare("DELETE FROM workspace_sessions WHERE id = ?").run(sessionId);
  } finally {
    db.close();
  }
}

function courses(db: DatabaseSync) {
  return db.prepare("SELECT data FROM courses ORDER BY code").all().map((row) => JSON.parse(String(row.data)) as Course);
}

function view(course: Course, email: string, managerView: boolean): LabClassView | undefined {
  const isManager = course.managers.includes(email);
  const student = course.students.find((student) => student.email === email);
  if (managerView ? !isManager : !student) return;
  return {
    code: course.code, name: course.name, instructor: course.instructor, isManager,
    ...(managerView ? { password: course.password, managers: course.managers } : {}),
    groups: managerView ? course.groups.map((group) => ({
      ...group,
      members: course.students.filter((member) => member.groupId === group.id)
        .map(({ email, name }) => ({ email, name: name || email })),
    })) : course.groups.map(({ id, name }) => ({ id, name })),
    groupId: student?.groupId,
    needsNewGroup: Boolean(student?.removedFromGroupId && !student.groupId),
    hasLegacyGroupCodes: course.groups.some((group) => typeof group.accessCode === "string"),
    labs: managerView ? course.labs : course.labs.filter((lab) => lab.published !== false),
    contributions: managerView ? course.contributions : student?.groupId
      ? course.contributions.filter((entry) => entry.groupId === student.groupId).map((entry) => ({
          ...entry, warnings: course.warnings.visual || course.warnings.audio ? entry.warnings : [],
        }))
      : [],
    warnings: course.warnings,
  };
}

export function listLabClasses(email: string, managerView: boolean) {
  const db = database();
  try {
    return courses(db).flatMap((course) => view(course, email.toLowerCase(), managerView) ?? []);
  } finally {
    db.close();
  }
}

const hashVoiceToken = (token: string) => createHash("sha256").update(token).digest("hex");

function voiceLab(db: DatabaseSync, email: string, code: string, labId: string) {
  const row = db.prepare("SELECT data FROM courses WHERE code = ?").get(code);
  const course = row && view(JSON.parse(String(row.data)), email, false);
  const lab = course?.labs.find((item) => item.id === labId);
  if (!course?.groupId || !lab) throw new WorkspaceError("Open a published lab after joining its group.", 403);
  const group = course.groups.find((item) => item.id === course.groupId)?.name;
  return { code, courseName: course.name, group, lab };
}

export function setVoiceLab(actor: LabActor, code: string, labId: string, action: "connect" | "select" | "disconnect") {
  const db = database();
  const email = actor.email.toLowerCase();
  try {
    if (action === "disconnect") {
      db.prepare("DELETE FROM voice_connections WHERE email = ?").run(email);
      return { connected: false };
    }
    voiceLab(db, email, code, labId);
    if (action === "select") {
      const result = db.prepare("UPDATE voice_connections SET name = ?, code = ?, lab_id = ? WHERE email = ?")
        .run(actor.name, code, labId, email);
      return { connected: Boolean(result.changes) };
    }
    const token = randomBytes(32).toString("base64url");
    db.prepare(`INSERT INTO voice_connections (email, name, hash, code, lab_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET name = excluded.name, hash = excluded.hash, code = excluded.code, lab_id = excluded.lab_id`)
      .run(email, actor.name, hashVoiceToken(token), code, labId);
    return { connected: true, token };
  } finally {
    db.close();
  }
}

export function voiceConnection(token: string) {
  const db = database();
  try {
    const row = db.prepare("SELECT email, name, code, lab_id FROM voice_connections WHERE hash = ?").get(hashVoiceToken(token));
    if (!row) throw new WorkspaceError("Connect VoiceOS from your student lab page.", 401);
    const actor = { email: String(row.email), name: String(row.name) };
    return { actor, context: voiceLab(db, actor.email, String(row.code), String(row.lab_id)) };
  } finally {
    db.close();
  }
}

export function executeLabCommand(actor: LabActor, command: LabCommand, voiceToken?: string) {
  const db = database();
  const email = actor.email.toLowerCase();
  try {
    db.exec("BEGIN IMMEDIATE");
    if (voiceToken) {
      const active = db.prepare("SELECT code, lab_id FROM voice_connections WHERE email = ? AND hash = ?").get(email, hashVoiceToken(voiceToken));
      if (!active) throw new WorkspaceError("Connect VoiceOS from your student lab page.", 401);
      if (command.action !== "contribute" || active.code !== command.code || active.lab_id !== command.labId) {
        throw new WorkspaceError("The active VoiceOS lab changed. Start the reading again.", 409);
      }
    }
    const row = db.prepare("SELECT data FROM courses WHERE code = ?").get(command.code);
    let course: Course | undefined = row && JSON.parse(String(row.data));
    if (command.action === "createClass") {
      if (course) throw new WorkspaceError("This course code is already in use.", 409);
      course = {
        code: command.code, name: command.name, instructor: actor.name,
        password: command.password, managers: [email], students: [], groups: [], labs: [], contributions: [],
        warnings: { visual: false, audio: false },
      };
    } else {
      if (!course) throw new WorkspaceError("Class not found.", 404);
      const manager = course.managers.includes(email);
      const student = course.students.find((student) => student.email === email);
      if (command.action === "joinClass") {
        if (command.password.join(" ") !== course.password.join(" ")) {
          throw new WorkspaceError("Check the class password.", 403);
        }
        if (student) student.name = actor.name;
        else course.students.push({ email, name: actor.name });
      } else if (command.action === "joinGroup") {
        if (!student) throw new WorkspaceError("Join the class first.", 403);
        const key = groupCodeKey(command.groupCode);
        const group = course.groups.find((group) => groupCodeKey(group.accessCode) === key);
        if (!group) throw new WorkspaceError("Check the group code.", 403);
        if (student.groupId && student.groupId !== group.id) throw new WorkspaceError("You already joined a group for this class.", 409);
        if (student.removedFromGroupId === group.id) {
          throw new WorkspaceError("You were removed from this group. Enter a code for another group.", 403);
        }
        student.name = actor.name;
        student.groupId = group.id;
        delete student.removedFromGroupId;
      } else if (command.action === "contribute") {
        const group = course.groups.find((group) => group.id === student?.groupId);
        if (!group) throw new WorkspaceError("Join a group before logging a reading.", 403);
        const lab = course.labs.find((lab) => lab.id === command.labId);
        if (!lab) throw new WorkspaceError("Lab not found.", 404);
        if (lab.published === false) throw new WorkspaceError("Your professor must publish this lab before you can submit readings.", 403);
        const errors = checkContribution(lab, command.checkpoint, command.values);
        if (errors.length) throw new WorkspaceError(errors.join(" "));
        const id = command.requestId ?? randomUUID();
        const existing = course.contributions.find((entry) => entry.id === id);
        if (existing && (existing.student !== email || existing.labId !== lab.id || existing.checkpoint !== command.checkpoint)) {
          throw new WorkspaceError("This submission identifier is already in use.", 409);
        }
        if (!existing) {
          const warnings = lab.criteria.flatMap((rule) => {
            const value = command.values[rule.metric];
            if (rule.checkpoint !== command.checkpoint || typeof value !== "number") return [];
            if ((rule.min === undefined || value >= rule.min) && (rule.max === undefined || value <= rule.max)) return [];
            const expected = rule.min === undefined ? `at most ${rule.max}` : rule.max === undefined ? `at least ${rule.min}` : `${rule.min} to ${rule.max}`;
            const unit = rule.unit ? ` ${rule.unit}` : "";
            return [{ id: randomUUID(), text: `${group.name} reported ${rule.metric} of ${value}${unit} at ${rule.checkpoint}. Expected ${expected}${unit}.` }];
          });
          course.contributions.push({
            id, labId: lab.id, checkpoint: command.checkpoint, groupId: group.id, student: email,
            values: command.values, warnings, savedAt: new Date().toISOString(),
          });
        }
      } else {
        if (!manager) throw new WorkspaceError("Only class managers can do that.", 403);
        switch (command.action) {
          case "inviteManager":
            if (!course.managers.includes(command.email)) course.managers.push(command.email);
            break;
          case "createGroup": {
            let accessCode: string[];
            do { accessCode = Array.from({ length: ELEMENT_CODE_LENGTH }, () => ELEMENTS[randomInt(ELEMENTS.length)].symbol); }
            while (course.groups.some((group) => groupCodeKey(group.accessCode) === groupCodeKey(accessCode)));
            course.groups.push({ id: randomUUID(), name: command.name, accessCode });
            break;
          }
          case "removeGroupMember": {
            const member = course.students.find((student) => student.email === command.email && student.groupId === command.groupId);
            if (!member) throw new WorkspaceError("This student is no longer in that group.", 409);
            delete member.groupId;
            member.removedFromGroupId = command.groupId;
            break;
          }
          case "createLab":
          case "updateLab": {
            const pairs = command.criteria.map((rule) => JSON.stringify([rule.checkpoint, rule.metric]));
            if (new Set(pairs).size !== pairs.length) throw new WorkspaceError("A checkpoint cannot have two fields with the same name.");
            const details = { name: command.name, criteria: command.criteria, ...(command.weight === undefined ? {} : { weight: command.weight }) };
            if (command.action === "createLab") {
              course.labs.push({ id: randomUUID(), ...details, published: false });
            } else {
              const lab = course.labs.find((item) => item.id === command.labId);
              if (!lab) throw new WorkspaceError("Lab not found.", 404);
              if (lab.published !== false) throw new WorkspaceError("This lab has already been published.", 409);
              Object.assign(lab, details);
            }
            break;
          }
          case "publishLab": {
            const lab = course.labs.find((item) => item.id === command.labId);
            if (!lab) throw new WorkspaceError("Lab not found.", 404);
            lab.published = true;
            break;
          }
          case "warnings":
            course.warnings = { visual: command.visual, audio: command.audio };
            break;
        }
      }
    }
    db.prepare("INSERT INTO courses (code, data) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET data = excluded.data")
      .run(course.code, JSON.stringify(course));
    db.exec("COMMIT");
    return view(course, email, course.managers.includes(email) && !["joinClass", "joinGroup", "contribute"].includes(command.action));
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}
