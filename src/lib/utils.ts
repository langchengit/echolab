/** Join class names, skipping falsy values. */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function median(a: number[]) {
  const b = [...a].sort((x, y) => x - y);
  const m = b.length >> 1;
  if (!b.length) return 0;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}

export function nowTime() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}
