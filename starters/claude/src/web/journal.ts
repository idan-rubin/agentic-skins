import { entriesIn, isObject, type ReadingEntry } from '../domain/entry.ts';
import { correction, fields, readEntry, type JournalEntry } from '../domain/corrections.ts';

/** The parts of Claude's artifact runtime this page uses. */
interface Snapshot {
  docs: { id: string; data(): unknown }[];
  metadata: { fromCache: boolean };
}
interface Journal {
  doc(id: string): {
    get(): Promise<{ exists: boolean; metadata: { fromCache: boolean }; data(): unknown }>;
    set(entry: ReadingEntry): Promise<void>;
    update(changes: Record<string, unknown>): Promise<void>;
  };
  onSnapshot(next: (snapshot: Snapshot) => void, error: () => void): () => void;
}
interface Runtime {
  use(name: 'db'): Promise<{ doc(path: string): { collection(name: string): Journal } } | null>;
  use(name: 'user'): Promise<{ id(): Promise<string | null> } | null>;
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error('Missing journal control: ' + id);
  return found as T;
}

const month = element<HTMLInputElement>('period');
const previous = element<HTMLButtonElement>('previous');
const next = element<HTMLButtonElement>('next');
const add = element<HTMLButtonElement>('new');
const entries = element<HTMLUListElement>('entries');
const empty = element('empty');
const status = element('status');
const toolbar = element('toolbar');
const editor = element<HTMLDialogElement>('editor');
const form = element<HTMLFormElement>('entry-form');
const book = element<HTMLInputElement>('book');
const day = element<HTMLInputElement>('day');
const note = element<HTMLTextAreaElement>('note');
const cancel = element<HTMLButtonElement>('cancel');
const save = element<HTMLButtonElement>('save');
const saveStatus = element('save-status');
const conflicts = element('conflicts');
const formatDay = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

let journal: Journal | undefined;
let saved = new Map<string, JournalEntry>();
let draft: {
  id: string;
  opened?: JournalEntry;
  write?: { values: ReadingEntry; changes?: ReturnType<typeof correction> };
} | undefined;

function calendarDate(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function row(id: string, entry: JournalEntry): HTMLLIElement {
  const item = document.createElement('li');
  const body = document.createElement('div');
  const title = document.createElement('h2');
  const date = document.createElement('time');
  title.textContent = entry.title;
  date.dateTime = entry.state.date.choices.find(value => value.startsWith(month.value + '-')) ?? entry.date;
  date.textContent = formatDay.format(new Date(date.dateTime + 'T12:00:00'));
  body.append(title, date);
  if (entry.note) {
    const text = document.createElement('p');
    text.textContent = entry.note;
    body.append(text);
  }
  const edit = document.createElement('button');
  edit.type = 'button';
  const needsReview = fields.some(field => entry.state[field].choices.length > 1);
  edit.textContent = needsReview ? 'Review conflicting edits' : 'Edit';
  edit.setAttribute('aria-label', edit.textContent + ' ' + entry.title);
  edit.addEventListener('click', () => openEditor(id));
  item.append(body, edit);
  return item;
}

function render(): void {
  if (!journal || toolbar.hidden) return;
  const shown = entriesIn(saved, month.value, entry => entry.state.date.choices);
  const notice = 'Some entries have conflicting edits. Open them to choose which values to keep.';
  if (shown.some(([, entry]) => fields.some(field => entry.state[field].choices.length > 1))) {
    status.textContent = notice;
  } else if (status.textContent === notice) {
    status.textContent = '';
  }
  entries.replaceChildren(...shown.map(([id, entry]) => row(id, entry)));
  empty.hidden = shown.length > 0;
  previous.disabled = month.value === month.min;
  next.disabled = month.value === month.max;
}

function shiftMonth(offset: number): void {
  const first = new Date(month.value + '-01T12:00:00');
  first.setMonth(first.getMonth() + offset);
  month.value = calendarDate(first).slice(0, 7);
  render();
}

function openEditor(id?: string): void {
  if (!journal || toolbar.hidden) return;
  const entry = id ? saved.get(id) : undefined;
  draft = { id: id ?? crypto.randomUUID(), opened: entry };
  element('editor-title').textContent = entry ? 'Edit entry' : 'New entry';
  book.value = entry?.title ?? '';
  note.value = entry?.note ?? '';
  const today = calendarDate(new Date());
  day.value = entry?.date ?? (today.startsWith(month.value) ? today : month.value + '-01');
  conflicts.replaceChildren();
  const inputs = { title: book, date: day, note };
  for (const field of fields) {
    const choices = entry?.state[field].choices;
    if (!choices || choices.length < 2) continue;
    const label = document.createElement('label');
    label.textContent = 'Conflicting ' + field + ' edits';
    const select = document.createElement('select');
    select.required = true;
    for (const [index, text] of ['Choose a value to keep', ...choices].entries()) {
      const option = document.createElement('option');
      option.value = index === 0 ? '' : String(index - 1);
      option.textContent = text || '(empty)';
      select.append(option);
    }
    select.addEventListener('change', () => {
      if (select.value !== '') inputs[field].value = choices[Number(select.value)]!;
    });
    label.append(select);
    conflicts.append(label);
  }
  book.readOnly = day.readOnly = note.readOnly = false;
  saveStatus.textContent = '';
  editor.showModal();
}

async function submit(): Promise<void> {
  if (!journal || !draft || save.disabled) return;
  const active = journal;
  const editing = draft;
  const values = { date: day.value, title: book.value.trim(), note: note.value };
  if (!values.title) { book.setCustomValidity('Enter a book title.'); book.reportValidity(); return; }
  const retry = Boolean(editing.write);
  const write = editing.write ??= {
    values,
    changes: editing.opened ? correction(editing.opened, values, crypto.randomUUID()) : undefined,
  };
  const changes = write.changes;
  save.disabled = cancel.disabled = true;
  book.readOnly = day.readOnly = note.readOnly = true;
  for (const select of conflicts.querySelectorAll('select')) select.disabled = true;
  saveStatus.textContent = 'Saving…';
  try {
    const ref = active.doc(editing.id);
    let committed = false;
    if (retry) {
      const stored = await ref.get();
      if (journal !== active) return;
      if (stored.metadata.fromCache) throw new Error('Unconfirmed read');
      if (stored.exists) {
        const data = stored.data();
        if (!isObject(data)) throw new Error('Unexpected stored entry');
        // A later correction may already have retired this write's marker by setting it to null.
        committed = !changes || Object.keys(changes).every(key => changes[key] === null || Object.hasOwn(data, key));
      }
    }
    if (!committed) {
      if (!changes) await ref.set(write.values);
      else if (Object.keys(changes).length) await ref.update(changes);
    }
    if (journal !== active || editing !== draft) return;
    month.value = write.values.date.slice(0, 7);
    editor.close();
    status.textContent = 'Entry saved.';
    render();
  } catch {
    if (journal === active) saveStatus.textContent = 'Couldn’t confirm this save. Retry to check it, or cancel to return to the journal.';
  } finally {
    if (journal === active) cancel.disabled = save.disabled = false;
  }
}

function unavailable(message: string): void {
  journal = undefined;
  saved.clear();
  draft = undefined;
  add.disabled = previous.disabled = next.disabled = month.disabled = save.disabled = true;
  toolbar.hidden = empty.hidden = true;
  entries.replaceChildren();
  if (editor.open) editor.close();
  form.reset();
  conflicts.replaceChildren();
  saveStatus.textContent = '';
  status.textContent = message;
}

async function openJournal(): Promise<void> {
  const claude = (window as { claude?: Runtime }).claude;
  const [db, user] = claude ? await Promise.all([claude.use('db'), claude.use('user')]) : [null, null];
  const reader = user ? await user.id() : null;
  if (!db || !reader) return unavailable('Open this journal in Claude, signed in, to see your entries.');
  // Each signed-in reader has a private journal under their own ID.
  const active = db.doc('data/users/' + reader + '/journal').collection('entries');
  journal = active;

  let confirmed = false;
  const waiting = setTimeout(() => {
    if (journal === active && !confirmed) status.textContent = 'Your journal can’t be reached yet. Anything shown may be out of date.';
  }, 10_000);
  active.onSnapshot(snapshot => {
    if (journal !== active) return;
    saved = new Map(snapshot.docs.flatMap(doc => {
      const entry = readEntry(doc.data());
      return entry ? [[doc.id, entry] as const] : [];
    }));
    if (!snapshot.metadata.fromCache) {
      confirmed = true;
      clearTimeout(waiting);
      if (status.textContent !== 'Entry saved.') status.textContent = '';
    }
    toolbar.hidden = false;
    add.disabled = false;
    render();
  }, () => {
    clearTimeout(waiting);
    unavailable('Your journal is unavailable right now. Reload the page to try again.');
  });
}

month.value = calendarDate(new Date()).slice(0, 7);
month.addEventListener('change', () => {
  // A browser without a month picker shows a plain text box.
  if (!/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(month.value)) month.value = calendarDate(new Date()).slice(0, 7);
  render();
});
previous.addEventListener('click', () => shiftMonth(-1));
next.addEventListener('click', () => shiftMonth(1));
add.addEventListener('click', () => openEditor());
cancel.addEventListener('click', () => editor.close());
book.addEventListener('input', () => book.setCustomValidity(''));
editor.addEventListener('cancel', event => { if (save.disabled) event.preventDefault(); });
editor.addEventListener('close', () => { draft = undefined; form.reset(); book.setCustomValidity(''); });
form.addEventListener('submit', event => { event.preventDefault(); void submit(); });
void openJournal().catch(() => unavailable('Your journal is unavailable right now. Reload the page to try again.'));
