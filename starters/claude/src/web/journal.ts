import { changedSince, entriesIn, isEntry, type ReadingEntry } from '../domain/entry.ts';

/** The parts of Claude's artifact runtime this page uses. */
interface Snapshot {
  docs: { id: string; data(): unknown }[];
  metadata: { fromCache: boolean };
}
interface Journal {
  doc(id: string): { set(entry: ReadingEntry): Promise<void> };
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
const formatDay = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

let journal: Journal | undefined;
let saved = new Map<string, ReadingEntry>();
let draft: { id: string; opened: ReadingEntry | undefined } | undefined;

function calendarDate(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function row(id: string, entry: ReadingEntry): HTMLLIElement {
  const item = document.createElement('li');
  const body = document.createElement('div');
  const title = document.createElement('h2');
  const date = document.createElement('time');
  title.textContent = entry.title;
  date.dateTime = entry.date;
  date.textContent = formatDay.format(new Date(entry.date + 'T12:00:00'));
  body.append(title, date);
  if (entry.note) {
    const text = document.createElement('p');
    text.textContent = entry.note;
    body.append(text);
  }
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.textContent = 'Edit';
  edit.setAttribute('aria-label', 'Edit ' + entry.title);
  edit.addEventListener('click', () => openEditor(id));
  item.append(body, edit);
  return item;
}

function render(): void {
  const shown = entriesIn(saved, month.value);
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
  const entry = id ? saved.get(id) : undefined;
  draft = { id: id ?? crypto.randomUUID(), opened: entry };
  element('editor-title').textContent = entry ? 'Edit entry' : 'New entry';
  book.value = entry?.title ?? '';
  note.value = entry?.note ?? '';
  const today = calendarDate(new Date());
  day.value = entry?.date ?? (today.startsWith(month.value) ? today : month.value + '-01');
  saveStatus.textContent = '';
  editor.showModal();
}

async function submit(): Promise<void> {
  if (!journal || !draft || save.disabled) return;
  const entry = { date: day.value, title: book.value.trim(), note: note.value };
  if (!entry.title) { book.setCustomValidity('Enter a book title.'); book.reportValidity(); return; }
  // Claude may have corrected this entry while the editor was open.
  const latest = saved.get(draft.id);
  if (changedSince(draft.opened, latest)) {
    draft.opened = latest;
    saveStatus.textContent = 'This entry changed. Cancel to review the latest version, or save again to use this draft.';
    return;
  }
  save.disabled = cancel.disabled = true;
  saveStatus.textContent = 'Saving…';
  try {
    await journal.doc(draft.id).set(entry);
    month.value = entry.date.slice(0, 7);
    editor.close();
    status.textContent = 'Entry saved.';
    render();
  } catch {
    saveStatus.textContent = 'Couldn’t confirm this save. Your draft is still here. Try again.';
  } finally {
    cancel.disabled = save.disabled = false;
  }
}

function unavailable(message: string): void {
  toolbar.hidden = empty.hidden = true;
  entries.replaceChildren();
  if (editor.open) editor.close();
  status.textContent = message;
}

async function openJournal(): Promise<void> {
  const claude = (window as { claude?: Runtime }).claude;
  const [db, user] = claude ? await Promise.all([claude.use('db'), claude.use('user')]) : [null, null];
  const reader = user ? await user.id() : null;
  if (!db || !reader) return unavailable('Open this journal in Claude, signed in, to see your entries.');
  // Each signed-in reader has a private journal under their own ID.
  journal = db.doc('data/users/' + reader + '/journal').collection('entries');

  let confirmed = false;
  const waiting = setTimeout(() => {
    if (!confirmed) status.textContent = 'Your journal can’t be reached yet. Anything shown may be out of date.';
  }, 10_000);
  journal.onSnapshot(snapshot => {
    saved = new Map(snapshot.docs.flatMap(doc => {
      const entry = doc.data();
      return isEntry(entry) ? [[doc.id, { date: entry.date, title: entry.title, note: entry.note }] as const] : [];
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
void openJournal();
