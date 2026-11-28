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

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
try {
  loadEnvFile(".env.local");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

const scope = {
  email: z.email().parse(process.env.BENCHLOG_VOICE_EMAIL),
  course: z.string().refine((code) => DEMO_COURSES.some((course) => course.code === code)).parse(process.env.BENCHLOG_VOICE_COURSE),
  group: z.enum(GROUPS.map((group) => group.id)).parse(process.env.BENCHLOG_VOICE_GROUP),
};
const requiredFields = z.array(z.string().regex(/^[a-z][a-z0-9 _-]{0,39}$/)).min(1).max(20).parse(
  JSON.parse(process.env.BENCHLOG_OBSERVATION_FIELDS ?? '["color","shape","condensation","smell"]'),
);

const schema = {
  sample: z.number().int().optional(),
  timepoint: z.number().optional(),
  absorbance: z.number().optional(),
  observations: z.record(z.string(), z.string().trim().min(1).max(500)).optional(),
};
type Values = z.infer<z.ZodObject<typeof schema>>;
type Kind = "absorbance" | "observations";
type Draft = {
  id: string;
  kind: Kind;
  values: Values;
  token: string;
  expires: number;
  saving?: boolean;
  saved?: boolean;
};

let draft: Draft | undefined;
const server = new McpServer({ name: "benchlog", version: "1.0.0" });
const reply = (message: string, isError = false) => ({
  content: [{ type: "text" as const, text: message }],
  isError,
});

function update(current: Draft, changes: Values) {
  const normalized = Object.fromEntries(Object.entries(changes.observations ?? {}).map(([field, value]) => [field.trim().toLowerCase(), value]));
  current.values = {
    ...current.values,
    ...changes,
    observations: { ...current.values.observations, ...normalized },
  };
  current.token = randomUUID();
  current.expires = Date.now() + 15 * 60_000;
}

function review(current: Draft) {
  const { sample, timepoint, absorbance, observations } = current.values;
  const missing: string[] = [];
  const invalid: string[] = [];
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
  return reply(`Read this back verbatim: "${summary} Do you want to save this reading?" Wait for the user's answer. Only after an explicit spoken yes call benchlog_confirm with token ${current.token} and confirmed=true. After no, call benchlog_reject with draft ID ${current.id}, then ask what to correct. A revision always requires a new readback and yes. Never speak the token.`);
}

server.registerTool("benchlog_prepare", {
  description: "Start an unsaved Benchlog reading. Use absorbance for numeric readings or observations for qualitative fields. Ask for missing details and read back complete drafts before requesting an explicit spoken yes.",
  inputSchema: { kind: z.enum(["absorbance", "observations"]), ...schema },
}, ({ kind, ...values }) => {
  if (draft && !draft.saved && Date.now() <= draft.expires) return reply(`An unsaved draft exists. Continue it or cancel before starting over. ${prompt(draft).content[0].text}`);
  draft = { id: randomUUID(), kind, values: {}, token: "", expires: 0 };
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
  const { missing, invalid, summary } = review(current);
  if (missing.length || invalid.length) return prompt(current);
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
    return reply("Benchlog couldn't save the reading. The draft is still available. Ask before trying again.", true);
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
