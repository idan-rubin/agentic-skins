/** Customize this record, its validators and the tool schemas when adapting the starter. */
export interface ReadingEntry {
  id: string;
  date: string;
  title: string;
  note: string;
}

export interface JournalSnapshot {
  journalId: string;
  revision: number;
  entries: ReadingEntry[];
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function hasFields(
  value: Record<string, unknown>,
  fields: readonly string[],
): boolean {
  return (
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

export const journalDatePattern = /^[1-9]\d{3}-\d{2}-\d{2}$/;

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !journalDatePattern.test(value))
    return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export const entryLimits = { id: 128, title: 200, note: 2000 } as const;

export function isEntry(value: unknown): value is ReadingEntry {
  return (
    isObject(value) &&
    hasFields(value, ["id", "date", "title", "note"]) &&
    typeof value.id === "string" &&
    value.id.length <= entryLimits.id &&
    /^[a-zA-Z0-9._-]+$/.test(value.id) &&
    isDate(value.date) &&
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    value.title.length <= entryLimits.title &&
    typeof value.note === "string" &&
    value.note.length <= entryLimits.note
  );
}
