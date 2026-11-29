import { isEntry, isObject, type ReadingEntry } from './entry.ts';

export const fields = ['title', 'date', 'note'] as const;
type Field = (typeof fields)[number];
const editKey = /^edit_(title|date|note)_([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i;
type Candidate = { base: string; value: string };
type FieldState = { base: string; keys: string[]; choices: string[] };
export interface JournalEntry extends ReadingEntry {
  state: Record<Field, FieldState>;
}

/** Existing records supply the base values. Each correction occupies a fresh field on the same document. */
export function readEntry(raw: unknown): JournalEntry | undefined {
  if (!isEntry(raw)) return undefined;
  const state = {} as Record<Field, FieldState>;
  const entry = { title: raw.title, date: raw.date, note: raw.note, state };
  const properties = Object.entries(raw).sort(([a], [b]) => a.localeCompare(b, 'en'));
  for (const field of fields) {
    const keys: string[] = [];
    const choices = new Set<string>();
    let baseChanged = false;
    for (const [key, change] of properties) {
      if (editKey.exec(key)?.[1] !== field || !isObject(change)) continue;
      if (typeof change.base !== 'string' ||
          typeof change.value !== 'string' || !isEntry({ ...entry, [field]: change.value })) continue;
      keys.push(key);
      choices.add(change.value);
      if (raw[field] !== change.base) baseChanged = true;
    }
    if (!keys.length || baseChanged) choices.add(raw[field]);
    state[field] = { base: raw[field], keys, choices: [...choices] };
    entry[field] = state[field].choices[0]!;
  }
  return entry;
}

/** One atomic field update. Concurrent writers can retire only the choices they actually saw. */
export function correction(opened: JournalEntry, values: ReadingEntry, id: string): Record<string, Candidate | null> {
  const update: Record<string, Candidate | null> = {};
  for (const field of fields) {
    const { base, keys, choices } = opened.state[field];
    if (opened[field] === values[field] && choices.length === 1) continue;
    for (const key of keys) update[key] = null;
    update['edit_' + field + '_' + id] = { base, value: values[field] };
  }
  return update;
}
