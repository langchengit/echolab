import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import { join } from "node:path";
import type { GroupId } from "../types";

export interface VoiceReading {
  id: string;
  savedAt: string;
  sample: number;
  timepoint?: number;
  absorbance?: number;
  observations?: Record<string, string>;
}

export interface VoiceScope {
  email: string;
  course: string;
  group: GroupId;
}

function directory(scope: VoiceScope) {
  const key = createHash("sha256").update(JSON.stringify([scope.email.toLowerCase(), scope.course, scope.group])).digest("hex");
  return join(/* turbopackIgnore: true */ process.env.BENCHLOG_VOICE_DATA_DIR ?? join(process.cwd(), ".benchlog"), key);
}

export async function saveVoiceReading(scope: VoiceScope, reading: VoiceReading) {
  const folder = directory(scope);
  await mkdir(folder, { recursive: true });
  const target = join(folder, `${reading.id}.json`);
  const temporary = join(folder, `${reading.id}.${process.pid}.tmp`);
  await writeFile(temporary, JSON.stringify(reading));
  try {
    await link(temporary, target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

export async function listVoiceReadings(scope: VoiceScope): Promise<VoiceReading[]> {
  const folder = directory(scope);
  let files: string[];
  try {
    files = await readdir(/* turbopackIgnore: true */ folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const readings: VoiceReading[] = await Promise.all(files.filter((file) => file.endsWith(".json")).map(async (file) => {
    const path = join(/* turbopackIgnore: true */ folder, file);
    return JSON.parse(await readFile(/* turbopackIgnore: true */ path, "utf8"));
  }));
  return readings.sort((first, second) => first.savedAt.localeCompare(second.savedAt));
}
