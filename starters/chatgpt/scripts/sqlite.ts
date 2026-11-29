import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** Local development and tests use the same migrations and SQL as the hosted D1 binding. */
export function openDatabase(file = ':memory:') {
  const db = new DatabaseSync(file);
  const migrations = new URL('../drizzle/', import.meta.url);
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY)');
    const migrated = db.prepare('SELECT name FROM _local_migrations WHERE name = ?');
    const record = db.prepare('INSERT INTO _local_migrations (name) VALUES (?)');
    for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
      if (migrated.get(name)) continue;
      db.exec(readFileSync(new URL(name, migrations), 'utf8'));
      record.run(name);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.close();
    throw error;
  }
  return {
    close: () => db.close(),
    prepare(sql: string) {
      const statement = db.prepare(sql);
      const withValues = (values: (string | number)[]) => ({
        bind: (...next: (string | number)[]) => withValues(next),
        async all<T>() { return { results: statement.all(...values) as T[] }; },
        async run() { return { meta: { changes: Number(statement.run(...values).changes) } }; },
      });
      return withValues([]);
    },
  };
}
