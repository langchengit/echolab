import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as z from "zod";
import { SAMPLES } from "../src/lib/config.ts";
import { validateReadingValues } from "../src/lib/readingValidation.ts";
import { saveVoiceReading, type VoiceReading } from "../src/lib/voiceReadings.ts";
import { DEMO_COURSES, GROUPS } from "../src/services/sampleData.ts";
import { checkContribution, criterionSchema, labCommand } from "../src/lib/labSchema.ts";
import type { LabClassView } from "../src/lib/labSchema.ts";
import { executeLabCommand, listLabClasses, WorkspaceError } from "../src/lib/labWorkspace.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
try {
  loadEnvFile(".env.local");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

const remoteUrl = process.env.ECHOLAB_VOICE_URL;
const remoteToken = process.env.ECHOLAB_VOICE_TOKEN;
if (Boolean(remoteUrl) !== Boolean(remoteToken)) throw new Error("Set both ECHOLAB_VOICE_URL and ECHOLAB_VOICE_TOKEN.");
const remote = remoteUrl && remoteToken ? { url: new URL("/api/voice-lab", remoteUrl), token: remoteToken } : undefined;
if (remote && remote.url.protocol !== "https:" && !(remote.url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(remote.url.hostname))) {
  throw new Error("Use an HTTPS address for remote VoiceOS access.");
}

const scope = {
  email: remote ? "" : z.email().parse(process.env.ECHOLAB_VOICE_EMAIL ?? process.env.BENCHLOG_VOICE_EMAIL),
  course: z.string().refine((code) => DEMO_COURSES.some((course) => course.code === code)).parse(process.env.BENCHLOG_VOICE_COURSE ?? "CHEM-11B"),
  group: z.enum(GROUPS.map((group) => group.id)).parse(process.env.BENCHLOG_VOICE_GROUP ?? "A"),
};
const requiredFields = z.array(z.string().regex(/^[a-z][a-z0-9 _-]{0,39}$/)).min(1).max(20).parse(
  JSON.parse(process.env.BENCHLOG_OBSERVATION_FIELDS ?? '["color","shape","condensation","smell"]'),
);

const schema = {
  sample: z.number().int().optional(),
  timepoint: z.number().optional(),
  absorbance: z.number().optional(),
  observations: z.record(z.string(), z.string().trim().min(1).max(500)).optional(),
  course: z.string().trim().toUpperCase().optional(),
  labId: z.uuid().optional(),
  checkpoint: z.string().trim().min(1).max(90).optional(),
  measurements: z.record(z.string().max(90), z.union([z.string().trim().min(1).max(500), z.number()])).optional(),
  labName: z.string().trim().min(1).max(90).optional(),
  criteria: z.array(criterionSchema).min(1).max(60).optional(),
};
type Values = z.infer<z.ZodObject<typeof schema>>;
type Kind = "absorbance" | "observations" | "lab" | "definition" | "publish";
type VoiceContext = { code: string; courseName: string; group: string; lab: LabClassView["labs"][number] };
type Draft = {
  id: string;
  kind: Kind;
  values: Values;
  token: string;
  expires: number;
  saving?: boolean;
  saved?: boolean;
  voiceLab?: VoiceContext;
};

let draft: Draft | undefined;
const server = new McpServer({ name: "EchoLab", version: "1.1.0" });
const reply = (message: string, isError = false) => ({
  content: [{ type: "text" as const, text: message }],
  isError,
});

async function voiceRequest<T>(command?: unknown): Promise<T> {
  if (!remote) throw new Error("VoiceOS remote access is not configured.");
  let response: Response;
  try {
    response = await fetch(remote.url, {
      method: command ? "POST" : "GET",
      headers: { Authorization: `Bearer ${remote.token}`, ...(command ? { "Content-Type": "application/json" } : {}) },
      body: command ? JSON.stringify(command) : undefined,
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
  } catch {
    throw new Error("VoiceOS could not reach the EchoLab server. Check the server address and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "EchoLab could not process the VoiceOS request.");
  return data as T;
}

const voiceError = (error: unknown) => reply(error instanceof Error ? error.message : "EchoLab could not complete the VoiceOS request.", true);

function update(current: Draft, changes: Values) {
  const normalized = Object.fromEntries(Object.entries(changes.observations ?? {}).map(([field, value]) => [field.trim().toLowerCase(), value]));
  current.values = {
    ...current.values,
    ...changes,
    ...(current.voiceLab ? { course: current.voiceLab.code, labId: current.voiceLab.lab.id, labName: current.voiceLab.lab.name } : {}),
    observations: { ...current.values.observations, ...normalized },
    measurements: changes.checkpoint && changes.checkpoint !== current.values.checkpoint
      ? changes.measurements ?? {}
      : { ...current.values.measurements, ...changes.measurements },
  };
  current.token = randomUUID();
  current.expires = Date.now() + 15 * 60_000;
}

function resolveLab(labs: ReturnType<typeof listLabClasses>[number]["labs"], { labId, labName }: Values) {
  if (labId) return labs.find((lab) => lab.id === labId);
  const matches = labs.filter((lab) => lab.name.toLowerCase() === labName?.toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

function review(current: Draft) {
  const { sample, timepoint, absorbance, observations, course, labId, checkpoint, measurements, labName, criteria } = current.values;
  const missing: string[] = [];
  const invalid: string[] = [];
  if (current.kind === "lab" || current.kind === "definition" || current.kind === "publish") {
    const manager = current.kind !== "lab";
    const voiceLab = current.voiceLab;
    const classes = voiceLab ? [] : listLabClasses(scope.email, manager);
    const selected = classes.find((item) => item.code === course);
    if (!course) missing.push("course");
    else if (!selected && !voiceLab) invalid.push("This account cannot access that class in this mode.");
    if (current.kind === "definition") {
      if (!labName) missing.push("lab name");
      if (!criteria?.length) missing.push("required fields and checkpoints");
      const rules = criteria?.map((rule) => `${rule.checkpoint}, ${rule.metric}, ${rule.type}${rule.unit ? ` in ${rule.unit}` : ""}${rule.min !== undefined ? `, minimum ${rule.min}` : ""}${rule.max !== undefined ? `, maximum ${rule.max}` : ""}`);
      return { missing, invalid, summary: `Course ${course}. Draft lab ${labName}. ${rules?.join(". ") ?? ""}` };
    }
    const lab = voiceLab?.lab ?? resolveLab(selected?.labs ?? [], current.values);
    if (!labId && !labName) missing.push("lab name");
    else if (selected && !lab) invalid.push("Choose a lab by its unique name or ID.");
    if (current.kind === "publish") {
      if (lab && lab.published !== false) invalid.push("This lab is already published.");
      return { missing, invalid, summary: `Publish ${lab?.name} for ${course}. Students can submit readings after publishing.`, lab };
    }
    if (selected && !selected.groupId) invalid.push("Join a group for this class first.");
    if (!checkpoint) missing.push("checkpoint");
    else if (lab) invalid.push(...checkContribution(lab, checkpoint, measurements ?? {}));
    const group = voiceLab?.group ?? selected?.groups.find((item) => item.id === selected.groupId)?.name;
    return {
      missing, invalid, lab,
      summary: `Course ${course}, ${group}, lab ${lab?.name}, checkpoint ${checkpoint}. ${Object.entries(measurements ?? {}).map(([key, value]) => {
        const unit = lab?.criteria.find((rule) => rule.checkpoint === checkpoint && rule.metric === key)?.unit;
        return `${key}: ${value}${unit ? ` ${unit}` : ""}`;
      }).join(". ")}`,
    };
  }
  if (sample === undefined) missing.push("sample number");
  else if (!SAMPLES.includes(sample)) invalid.push(`Use a sample number from 1 to ${SAMPLES.length}.`);
  if (current.kind === "absorbance") {
    if (timepoint === undefined) missing.push("timepoint");
    if (absorbance === undefined) missing.push("absorbance");
    if (timepoint !== undefined && absorbance !== undefined) {
      const error = validateReadingValues(null, timepoint, absorbance);
      if (error) invalid.push(error);
    }
  } else {
    missing.push(...requiredFields.filter((field) => !observations?.[field]));
  }
  const lines = [
    `Course ${scope.course}, Group ${scope.group}, sample ${sample ?? "unspecified"}.`,
    current.kind === "absorbance"
      ? `Timepoint ${timepoint} minutes, absorbance ${absorbance}.`
      : Object.entries(observations ?? {}).map(([field, value]) => `${field}: ${value}`).join(". "),
  ];
  return { missing, invalid, summary: lines.join(" ") };
}

function prompt(current: Draft) {
  if (!current.token) return reply(`Nothing saved. Ask what to correct, then call benchlog_revise with draft ID ${current.id}, or cancel to start over.`);
  const { missing, invalid, summary } = review(current);
  if (missing.length || invalid.length) {
    return reply(`Draft ${current.id}. Nothing saved. ${missing.length ? `Ask the user for: ${missing.join(", ")}. ` : ""}${invalid.join(" ")} Use benchlog_revise with the supplied details.`);
  }
  const action = current.kind === "publish" ? "publish this lab" : current.kind === "definition" ? "save this lab draft" : "save this reading";
  return reply(`Read this back verbatim: "${summary} Do you want to ${action}?" Wait for the user's answer. Only after an explicit spoken yes call benchlog_confirm with token ${current.token} and confirmed=true. After no, call benchlog_reject with draft ID ${current.id}, then ask what to correct. A revision always requires a new readback and yes. Never speak the token.`);
}

server.registerTool("echolab_classes", {
  description: "Find the active student lab and its required fields for requests such as 'Echo, log this data'. For a local professor workspace, list managed labs.",
  inputSchema: { mode: z.enum(["student", "professor"]) },
}, async ({ mode }) => {
  if (remote) {
    if (mode !== "student") return reply("This VoiceOS connection is for student labs.", true);
    try { return reply(JSON.stringify(await voiceRequest<VoiceContext>())); }
    catch (error) { return voiceError(error); }
  }
  const classes = listLabClasses(scope.email, mode === "professor").map((course) => ({
    code: course.code, name: course.name, group: course.groups.find((group) => group.id === course.groupId)?.name, labs: course.labs,
  }));
  return reply(JSON.stringify(classes));
});

server.registerTool("echolab_range_warnings", {
  description: "Read a class’s recent range warnings aloud in VoiceOS. Professor mode is restricted to class managers. Student warnings follow the professor’s audio setting.",
  inputSchema: { mode: z.enum(["student", "professor"]), course: z.string().trim().toUpperCase() },
}, ({ mode, course }) => {
  if (remote) return reply("Remote VoiceOS reads enabled range warnings after submitting a reading.");
  const selected = listLabClasses(scope.email, mode === "professor").find((item) => item.code === course);
  if (!selected) return reply("This account cannot access that class in this mode.", true);
  if (mode === "student" && !selected.warnings.audio) return reply("Student audio warnings are off for this class.");
  const warnings = selected.contributions.flatMap((entry) => entry.warnings).slice(-5).reverse();
  return reply(warnings.length ? warnings.map((warning) => warning.text).join(" ") : "No readings are outside the expected ranges.");
});

server.registerTool("benchlog_prepare", {
  description: "When the student says 'Echo, log this data', use kind lab with the spoken measurements. A connected student uses the lab open in EchoLab automatically. Ask only for missing details and request spoken confirmation. Local professor commands use definition or publish. Legacy sample readings use absorbance or observations.",
  inputSchema: { kind: z.enum(["absorbance", "observations", "lab", "definition", "publish"]), ...schema },
}, async ({ kind, ...values }) => {
  if (remote && kind !== "lab") return reply("Use kind lab to record a reading in the open student lab.", true);
  if (draft?.saving) return reply("The confirmed reading is currently being saved.", true);
  let voiceLab: VoiceContext | undefined;
  if (remote) {
    try { voiceLab = await voiceRequest<VoiceContext>(); }
    catch (error) { return voiceError(error); }
    if (draft?.saving) return reply("The confirmed reading is currently being saved.", true);
    if ((values.course && values.course !== voiceLab.code) ||
        (values.labId && values.labId !== voiceLab.lab.id) ||
        (values.labName && values.labName.toLowerCase() !== voiceLab.lab.name.toLowerCase())) {
      return reply(`The active lab is ${voiceLab.lab.name} in ${voiceLab.code}. Open the intended lab and try again.`, true);
    }
    const checkpoints = [...new Set(voiceLab.lab.criteria.map((field) => field.checkpoint))];
    if (!values.checkpoint && checkpoints.length === 1) values.checkpoint = checkpoints[0];
  }
  if (draft && !draft.saved && Date.now() <= draft.expires && draft.voiceLab?.lab.id === voiceLab?.lab.id) {
    return reply(`An unsaved draft exists. Continue it or cancel before starting over. ${prompt(draft).content[0].text}`);
  }
  draft = { id: randomUUID(), kind, values: {}, token: "", expires: 0, voiceLab };
  update(draft, values);
  return prompt(draft);
});

server.registerTool("benchlog_revise", {
  description: "Supply missing fields or correct only the fields the user specifies. After a no, ask what to correct before calling. Read the updated draft back and ask for a fresh yes.",
  inputSchema: { draftId: z.uuid(), ...schema },
}, ({ draftId, ...changes }) => {
  if (!draft || draft.id !== draftId || draft.saved || draft.saving || Date.now() > draft.expires) {
    return reply("This draft cannot be revised. Start a new reading if needed.", true);
  }
  update(draft, changes);
  return prompt(draft);
});

server.registerTool("benchlog_cancel", {
  description: "Discard the unsaved reading if the user asks to cancel or start over.",
  inputSchema: {},
}, () => {
  if (draft?.saving) return reply("The confirmed reading is currently being saved.", true);
  draft = undefined;
  return reply("Draft cleared.");
});

server.registerTool("benchlog_reject", {
  description: "Use when the user says no to the readback. Invalidate its confirmation and ask what to correct, or cancel if the user wants to start over.",
  inputSchema: { draftId: z.uuid() },
}, ({ draftId }) => {
  if (!draft || draft.id !== draftId || draft.saved || draft.saving || Date.now() > draft.expires) {
    return reply("This draft is no longer awaiting a correction.", true);
  }
  draft.token = "";
  return reply(`Nothing saved. Ask what to correct, then call benchlog_revise with draft ID ${draft.id}. If the entire reading is wrong, cancel this draft and ask for the new reading.`);
});

server.registerTool("benchlog_confirm", {
  description: "Save the exact reviewed draft only after the user explicitly says yes. Never call after no, silence, ambiguity, or before reading it back.",
  inputSchema: { token: z.uuid(), confirmed: z.literal(true) },
}, async ({ token }) => {
  const current = draft;
  if (!current || current.token !== token || Date.now() > current.expires) return reply("Review the current draft and obtain a fresh confirmation.", true);
  if (current.saved) return reply("This reading is already saved.");
  if (current.saving) return reply("This reading is already being saved.", true);
  const { missing, invalid, summary, lab } = review(current);
  if (missing.length || invalid.length) return prompt(current);
  if (current.kind === "lab" || current.kind === "definition" || current.kind === "publish") {
    const { course, checkpoint, measurements, labName, criteria } = current.values;
    const command = labCommand.safeParse(current.kind === "lab"
      ? { action: "contribute", code: course, labId: lab?.id, checkpoint, values: measurements, requestId: current.id }
      : current.kind === "publish"
        ? { action: "publishLab", code: course, labId: lab?.id }
        : { action: "createLab", code: course, name: labName, criteria });
    if (!command.success) return reply(command.error.issues[0]?.message ?? "Check the draft.", true);
    current.saving = true;
    try {
      if (remote) {
        const result = await voiceRequest<{ warnings: string[] }>(command.data);
        current.saved = true;
        return reply(`Saved. ${summary} ${result.warnings.join(" ")}`.trim());
      }
      const updated = executeLabCommand({ email: scope.email, name: scope.email }, command.data);
      current.saved = true;
      const warning = updated?.warnings.audio && updated.contributions.find((entry) => entry.id === current.id)?.warnings.map((item) => item.text).join(" ");
      return reply(`Saved. ${summary}${warning ? ` ${warning}` : ""}`);
    } catch (error) {
      return remote ? voiceError(error) : reply(error instanceof WorkspaceError ? error.message : "EchoLab could not save the draft.", true);
    } finally {
      current.saving = false;
    }
  }
  const { sample, timepoint, absorbance, observations } = current.values;
  if (sample === undefined) return reply("A sample number is required.", true);
  const reading: VoiceReading = { id: current.id, savedAt: new Date().toISOString(), sample };
  if (current.kind === "absorbance") Object.assign(reading, { timepoint, absorbance });
  else reading.observations = observations;
  current.saving = true;
  try {
    await saveVoiceReading(scope, reading);
    current.saved = true;
    return reply(`Saved. ${summary}`);
  } catch {
    return reply("EchoLab couldn't save the reading. The draft is still available. Ask before trying again.", true);
  } finally {
    current.saving = false;
  }
});

async function main() {
  await server.connect(new StdioServerTransport());
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
