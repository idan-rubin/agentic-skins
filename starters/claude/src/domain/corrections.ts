import { isEntry, isField, isObject, type ReadingEntry } from "./entry.ts";

export const fields = ["title", "date", "note"] as const;
type Field = (typeof fields)[number];
type PageEdit = { base: string; value: string };
type FieldState = { base: string; keys: string[]; choices: string[] };
export interface JournalEntry extends ReadingEntry {
  state: Record<Field, FieldState>;
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const markerPrefix = (field: Field) => "edit_" + field + "_";

function readField(field: Field, base: string, properties: [string, unknown][]): FieldState {
  const prefix = markerPrefix(field);
  const keys: string[] = [];
  const chat = new Set<string>();
  const page = new Set<string>();
  let baseChanged = false;
  for (const [key, edit] of properties) {
    if (edit === null || !key.startsWith(prefix) || !uuid.test(key.slice(prefix.length))) continue;
    if (isField(field, edit)) {
      chat.add(edit);
    } else if (isObject(edit) && isField(field, edit.base) && isField(field, edit.value)) {
      page.add(edit.value);
      if (edit.base !== base) baseChanged = true;
    } else {
      continue;
    }
    keys.push(key);
  }
  const choices = new Set<string>();
  if (!page.size || baseChanged || chat.size) choices.add(base);
  if (chat.size > 1 || page.size) for (const value of chat) choices.add(value);
  for (const value of page) choices.add(value);
  return { base, keys, choices: [...choices] };
}

export function readEntry(raw: unknown): JournalEntry | undefined {
  if (!isEntry(raw)) return undefined;
  const properties = Object.entries(raw);
  const state = {
    title: readField("title", raw.title, properties),
    date: readField("date", raw.date, properties),
    note: readField("note", raw.note, properties),
  };
  return { title: state.title.choices[0]!, date: state.date.choices[0]!, note: state.note.choices[0]!, state };
}

export function correction(opened: JournalEntry, values: ReadingEntry, id: string): Record<string, PageEdit | null> {
  const update: Record<string, PageEdit | null> = {};
  for (const field of fields) {
    const { base, keys, choices } = opened.state[field];
    if (opened[field] === values[field] && choices.length === 1) continue;
    for (const key of keys) update[key] = null;
    update[markerPrefix(field) + id] = { base, value: values[field] };
  }
  return update;
}
