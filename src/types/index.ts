export type Role = "student" | "teacher";
export type GroupId = "A" | "B" | "C";
/** A teacher can look at one group or at every group's averages. */
export type GroupSelection = GroupId | "ALL";

export interface Group {
  id: GroupId;
  name: string;
  members: [name: string, initials: string][];
}

export type EntryStatus = "" | "replaced" | "kept" | "asked";

export interface Entry {
  id: number;
  g: GroupId;
  s: number; // sample number
  tp: number; // timepoint in minutes
  v: number; // absorbance
  wl: number; // wavelength in nm
  by: string; // initials of the person who logged it
  src: "Voice" | "Instrument";
  t: string; // clock time it was logged
  st: EntryStatus;
}

export interface User {
  id: string;
  email: string;
  name: string;
  ini: string;
  role: Role;
  institution: string;
  defaultGroup?: GroupId;
}

export interface Enrollment {
  code: string;
  group?: GroupId;
}

export type ColumnKey = "t" | "s" | "tp" | "v" | "wl" | "by" | "src" | "st";

export interface Column {
  k: ColumnKey;
  l: string;
  r?: boolean; // right-aligned
  show: boolean;
}

export type GroupByKey = "" | "s" | "tp" | "by";

export interface SortState {
  k: ColumnKey;
  d: 1 | -1;
}

export interface ParsedReading {
  s: number | null;
  tp: number | null;
  v: number | null;
}

export interface PendingReading {
  tp: number;
  v: number;
}

export type AddResult = { ok: true } | { error: string } | { needsSample: PendingReading };

export interface SeriesPoint {
  tp: number;
  v: number;
  flag?: boolean;
}

export interface Series {
  key: string;
  name: string;
  color: string;
  pts: SeriesPoint[];
}

export interface ToastState {
  msg: string;
  canUndo: boolean;
}

export interface NavItem {
  label: string;
  href: string;
}
