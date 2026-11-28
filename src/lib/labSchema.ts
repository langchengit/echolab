import * as z from "zod";
import { ELEMENTS, ELEMENT_CODE_LENGTH } from "./elements.ts";

const title = z.string().trim().min(1).max(90);
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{1,29}$/);
const elementSymbols = new Set(ELEMENTS.map((element) => element.symbol));
const password = z.array(z.string().refine((symbol) => elementSymbols.has(symbol), "Choose a valid element.")).length(ELEMENT_CODE_LENGTH);
const legacyGroupCode = z.string().trim().toUpperCase().regex(/^[A-F0-9]{8}$/);
const identifier = z.uuid();

export const criterionSchema = z.object({
  checkpoint: title,
  metric: title,
  unit: z.string().trim().max(30).default(""),
  type: z.enum(["number", "text"]),
  min: z.number().optional(),
  max: z.number().optional(),
}).refine((rule) => rule.min === undefined || rule.max === undefined || rule.min <= rule.max, "Minimum must be at most the maximum.")
  .refine((rule) => rule.type === "number" || (rule.min === undefined && rule.max === undefined), "A text field cannot have a numeric range.");

const labDetails = { code, name: title, weight: z.number().min(0).max(100).optional(), criteria: z.array(criterionSchema).min(1).max(60) };

export const labCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("createClass"), code, name: title, password }),
  z.object({ action: z.literal("joinClass"), code, password }),
  z.object({ action: z.literal("inviteManager"), code, email: z.email().trim().toLowerCase() }),
  z.object({ action: z.literal("createGroup"), code, name: title }),
  z.object({ action: z.literal("joinGroup"), code, groupCode: z.union([password, legacyGroupCode]) }),
  z.object({ action: z.literal("removeGroupMember"), code, groupId: identifier, email: z.email().trim().toLowerCase() }),
  z.object({ action: z.literal("createLab"), ...labDetails }),
  z.object({ action: z.literal("updateLab"), labId: identifier, ...labDetails }),
  z.object({ action: z.literal("publishLab"), code, labId: identifier }),
  z.object({ action: z.literal("warnings"), code, visual: z.boolean(), audio: z.boolean() }),
  z.object({
    action: z.literal("contribute"), code, labId: identifier, checkpoint: title,
    values: z.record(z.string().max(90), z.union([z.string().trim().min(1).max(500), z.number()])),
    requestId: identifier.optional(),
  }),
]);

export type LabCommand = z.infer<typeof labCommand>;
export type Criterion = z.infer<typeof criterionSchema>;
export interface CourseGroup { id: string; name: string; accessCode: string[] | string }
export interface GroupMember { email: string; name: string }
export interface ManagedCourseGroup extends CourseGroup { members: GroupMember[] }
export interface Lab { id: string; name: string; weight?: number; criteria: Criterion[]; published?: boolean }
export interface LabWarning { id: string; text: string }
export interface Contribution {
  id: string;
  labId: string;
  checkpoint: string;
  groupId: string;
  student: string;
  values: Record<string, string | number>;
  warnings: LabWarning[];
  savedAt: string;
}
export interface LabClassView {
  code: string;
  name: string;
  instructor: string;
  isManager: boolean;
  password?: string[];
  managers?: string[];
  groups: Omit<CourseGroup, "accessCode">[] | ManagedCourseGroup[];
  groupId?: string;
  needsNewGroup?: boolean;
  hasLegacyGroupCodes?: boolean;
  labs: Lab[];
  contributions: Contribution[];
  warnings: { visual: boolean; audio: boolean };
}

export function checkContribution(lab: Lab, checkpoint: string, values: Record<string, string | number>) {
  const rules = lab.criteria.filter((rule) => rule.checkpoint === checkpoint);
  if (!rules.length) return ["Choose a checkpoint defined for this lab."];
  const errors: string[] = [];
  for (const rule of rules) {
    if (!Object.hasOwn(values, rule.metric) || values[rule.metric] === "") errors.push(`Missing ${rule.metric}.`);
    else if (typeof values[rule.metric] !== (rule.type === "number" ? "number" : "string")) {
      errors.push(`${rule.metric} must be ${rule.type === "number" ? "a number" : "text"}.`);
    }
  }
  for (const field of Object.keys(values)) {
    if (!rules.some((rule) => rule.metric === field)) errors.push(`${field} is not a field for this checkpoint.`);
  }
  return errors;
}
