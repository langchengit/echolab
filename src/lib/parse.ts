// Turns spoken or typed text like "Sample 6 at 20 min, zero point four seven" into a reading.
import type { ParsedReading } from "@/types";

const WORDS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20,
};

export function parseReading(txt: string): ParsedReading {
  let s = " " + txt.toLowerCase().replace(/,/g, " ") + " ";
  s = s.replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|twenty)\b/g, (w) => String(WORDS[w]));
  s = s.replace(/(\d)\s*point\s*/g, "$1.").replace(/\bpoint\s*/g, "0.");
  const joinDigits = /(\.\d+)\s+(\d)(?!\d*\s*min)/;
  while (joinDigits.test(s)) s = s.replace(joinDigits, "$1$2");
  const sm = s.match(/\b(?:sample|s)\s*(\d+)/);
  const tm = s.match(/(\d+)\s*min/);
  const vm = s.match(/(\d*\.\d+)/);
  return { s: sm ? +sm[1] : null, tp: tm ? +tm[1] : null, v: vm ? +vm[1] : null };
}
