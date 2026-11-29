/** Customize this record, its validators and the operator skill when adapting the starter. */
export interface ReadingEntry {
  date: string;
  title: string;
  note: string;
}

/** Saved entries by their stable ID. */
export type Entries = ReadonlyMap<string, ReadingEntry>;

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

export const entryLimits = { title: 200, note: 2000 } as const;

/** Claude and the page both write entries, so the page checks every one it reads. */
export function isEntry(value: unknown): value is ReadingEntry {
  return (
    isObject(value) &&
    isDate(value.date) &&
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    value.title.length <= entryLimits.title &&
    typeof value.note === "string" &&
    value.note.length <= entryLimits.note
  );
}

/** One month of the journal, newest first. */
export function entriesIn(
  entries: Entries,
  month: string,
): [id: string, entry: ReadingEntry][] {
  return [...entries]
    .filter(([, entry]) => entry.date.startsWith(month + "-"))
    .sort(
      ([firstId, first], [secondId, second]) =>
        second.date.localeCompare(first.date) ||
        firstId.localeCompare(secondId),
    );
}

/** True when the saved entry is no longer the one an editor opened. */
export function changedSince(
  opened: ReadingEntry | undefined,
  saved: ReadingEntry | undefined,
): boolean {
  if (!opened || !saved) return opened !== saved;
  return (
    opened.date !== saved.date ||
    opened.title !== saved.title ||
    opened.note !== saved.note
  );
}
