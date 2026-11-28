import { SAMPLES, TIMEPOINTS } from "./config.ts";

export function validateReadingValues(sample: number | null, timepoint: number, absorbance: number | null) {
  if (!TIMEPOINTS.includes(timepoint)) return `Use a timepoint of ${TIMEPOINTS.join(", ")} minutes.`;
  if (absorbance === null || !Number.isFinite(absorbance) || absorbance < 0 || absorbance > 4) {
    return "Absorbance should be a number between 0 and 4.";
  }
  if (sample !== null && !SAMPLES.includes(sample)) return `This run has samples 1 to ${SAMPLES.length}.`;
}
