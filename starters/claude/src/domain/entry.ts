export interface ReadingEntry {
  date: string;
  title: string;
  note: string;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export const journalDatePattern = /^[1-9]\d{3}-\d{2}-\d{2}$/;
export const entryLimits = { title: 200, note: 2000 } as const;

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !journalDatePattern.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isField(field: keyof ReadingEntry, value: unknown): value is string {
  if (typeof value !== "string") return false;
  switch (field) {
    case "date": return isDate(value);
    case "title": return value.length <= entryLimits.title && value.trim().length > 0;
    case "note": return value.length <= entryLimits.note;
  }
}

export function isEntry(value: unknown): value is ReadingEntry {
  return isObject(value) && isDate(value.date) && isField("title", value.title) && isField("note", value.note);
}

export function entriesIn<T extends ReadingEntry>(
  entries: ReadonlyMap<string, T>,
  month: string,
  dates: (entry: T) => readonly string[] = entry => [entry.date],
): [id: string, entry: T, visibleDate: string][] {
  const shown: [string, T, string][] = [];
  for (const [id, entry] of entries) {
    const date = dates(entry).find(candidate => candidate.startsWith(month + "-"));
    if (date) shown.push([id, entry, date]);
  }
  return shown.sort(([a, , dayA], [b, , dayB]) => dayB.localeCompare(dayA) || a.localeCompare(b));
}
