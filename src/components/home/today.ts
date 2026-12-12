/** Day of the year, 1–366. */
export function dayOfYear(date: Date): number {
  return Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86_400_000,
  );
}

/** e.g. "Monday, 16 November 2026 · No. 320". */
export function dateLine(date: Date): { date: string; edition: string } {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const month = date.toLocaleDateString("en-GB", { month: "long" });
  return { date: `${weekday}, ${date.getDate()} ${month} ${date.getFullYear()}`, edition: `No. ${dayOfYear(date)}` };
}
