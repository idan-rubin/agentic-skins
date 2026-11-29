import {
  hasFields,
  isDate,
  isEntry,
  isObject,
  type JournalSnapshot,
  type ReadingEntry,
} from "../domain/entry.ts";
import { JournalError } from "./http.ts";

export interface Statement {
  bind(...values: (string | number)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface JournalDB {
  prepare(query: string): Statement;
}

type Row = { revision: number } & (ReadingEntry | { id: null });

/** One instance per verified request. No caller-supplied journalId selects the owner. */
export class Journal {
  private readonly db: JournalDB;
  private readonly owner: string;

  constructor(db: JournalDB, owner: string) {
    this.db = db;
    this.owner = owner;
  }

  async read(input: unknown): Promise<JournalSnapshot> {
    if (
      !isObject(input) ||
      !hasFields(input, ["from", "to"]) ||
      !isDate(input.from) ||
      !isDate(input.to) ||
      input.from > input.to ||
      Date.parse(input.to) - Date.parse(input.from) > 365 * 86_400_000
    ) {
      throw new JournalError(
        400,
        "Choose an inclusive date range of up to 366 days.",
      );
    }
    // Read the revision and range in the same SQLite snapshot, including an empty range.
    const { results } = await this.db
      .prepare(
        `
      SELECT state.revision, e.id, e.date, e.title, e.note
      FROM (SELECT COALESCE(MAX(revision), 0) AS revision FROM journal_entries WHERE owner = ?) AS state
      LEFT JOIN journal_entries AS e ON e.owner = ? AND e.date BETWEEN ? AND ?
      ORDER BY e.date DESC, e.id
    `,
      )
      .bind(this.owner, this.owner, input.from, input.to)
      .all<Row>();
    const entries: ReadingEntry[] = [];
    for (const row of results) {
      if (row.id !== null)
        entries.push({
          id: row.id,
          date: row.date,
          title: row.title,
          note: row.note,
        });
    }
    return { journalId: this.owner, revision: results[0]!.revision, entries };
  }

  async save(input: unknown): Promise<{ revision: number }> {
    if (
      !isObject(input) ||
      !hasFields(input, ["journalId", "revision", "entry"]) ||
      typeof input.journalId !== "string" ||
      !input.journalId ||
      typeof input.revision !== "number" ||
      !Number.isSafeInteger(input.revision) ||
      input.revision < 0 ||
      !isEntry(input.entry)
    )
      throw new JournalError(
        400,
        "Supply a valid entry, journalId and revision.",
      );
    if (input.journalId !== this.owner)
      throw new JournalError(
        409,
        "The signed-in account changed. Reopen your journal.",
      );
    const { id, date, title, note } = input.entry;
    const next = input.revision + 1;
    // Compare and write atomically. A stable id updates an existing entry on correction.
    const result = await this.db
      .prepare(
        `
      INSERT INTO journal_entries (owner, id, date, title, note, revision)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE ? = (SELECT COALESCE(MAX(revision), 0) FROM journal_entries WHERE owner = ?)
      ON CONFLICT (owner, id) DO UPDATE SET date = excluded.date, title = excluded.title,
        note = excluded.note, revision = excluded.revision
    `,
      )
      .bind(this.owner, id, date, title, note, next, input.revision, this.owner)
      .run();
    if (result.meta.changes !== 1)
      throw new JournalError(
        409,
        "Your journal changed. Read it again before saving.",
      );
    return { revision: next };
  }
}
