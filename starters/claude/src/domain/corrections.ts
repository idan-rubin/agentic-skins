import { isEntry, type ReadingEntry } from "./entry.ts";

export const fields = ["title", "date", "note"] as const;
type Field = (typeof fields)[number];
type FieldState = { keys: string[]; choices: string[] };
export interface JournalEntry extends ReadingEntry {
  state: Record<Field, FieldState>;
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const markerPrefix = (field: Field) => "edit_" + field + "_";

/**
 * The three fields hold the latest saved value. Each correction also leaves a
 * marker field, so two writers who change one field at the same moment both
 * leave a trace.
 */
export function readEntry(raw: unknown): JournalEntry | undefined {
  if (!isEntry(raw)) return undefined;
  const stored: Record<string, unknown> = { ...raw };
  const state = {} as Record<Field, FieldState>;
  for (const field of fields) {
    const prefix = markerPrefix(field);
    const keys = Object.keys(stored).filter(
      (key) =>
        key.startsWith(prefix) &&
        uuid.test(key.slice(prefix.length)) &&
        isEntry({ ...raw, [field]: stored[key] }),
    );
    const values = new Set(keys.map((key) => stored[key] as string));
    state[field] = {
      keys,
      choices:
        values.size > 1 ? [...new Set([raw[field], ...values])] : [raw[field]],
    };
  }
  return { date: raw.date, title: raw.title, note: raw.note, state };
}

/**
 * One atomic update. A writer retires only the markers it saw, so an edit it
 * never saw still shows as a conflict.
 */
export function correction(
  opened: JournalEntry,
  values: ReadingEntry,
  id: string,
): Record<string, string | null> {
  const update: Record<string, string | null> = {};
  for (const field of fields) {
    const { keys, choices } = opened.state[field];
    if (opened[field] === values[field] && choices.length === 1) continue;
    update[field] = values[field];
    for (const key of keys) update[key] = null;
    update[markerPrefix(field) + id] = values[field];
  }
  return update;
}
