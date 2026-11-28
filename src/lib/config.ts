import type { Column, NavItem, Role } from "@/types";

export const siteConfig = {
  name: "Benchlog",
  description: "Log readings by voice, see them on every device.",
  className: "Chemistry 11B",
  runLabel: "Absorbance run · Nov 28",
};

export const TIMEPOINTS = [0, 10, 20];
export const SAMPLES = [1, 2, 3, 4, 5, 6];
export const EXPECTED_PER_GROUP = TIMEPOINTS.length * SAMPLES.length;
export const WAVELENGTH_NM = 600;
/** A reading is flagged when it sits this far (as a fraction) from its group's median. */
export const FLAG_THRESHOLD = 0.4;

export const COLUMNS: Column[] = [
  { k: "t", l: "Time", show: true },
  { k: "s", l: "Sample", show: true },
  { k: "tp", l: "Timepoint", show: true },
  { k: "v", l: "Absorbance", r: true, show: true },
  { k: "wl", l: "λ (nm)", r: true, show: true },
  { k: "by", l: "By", show: true },
  { k: "src", l: "Source", show: true },
  { k: "st", l: "Status", show: true },
];

export function navFor(role: Role): NavItem[] {
  const items = [
    { label: "Readings", href: "/readings" },
    { label: "Charts", href: "/charts" },
  ];
  return role === "teacher" ? [{ label: "Class", href: "/class" }, ...items] : items;
}

export const homeFor = (role: Role) => (role === "teacher" ? "/class" : "/readings");
