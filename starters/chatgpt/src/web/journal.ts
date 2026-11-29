import { isEntry, isObject, type JournalSnapshot, type ReadingEntry } from '../domain/entry.ts';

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
const retry = element<HTMLButtonElement>('retry');
const signIn = element<HTMLAnchorElement>('sign-in');
const signOut = element<HTMLAnchorElement>('sign-out');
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

let snapshot: JournalSnapshot | undefined;
let draft: { id: string; journalId: string; revision: number } | undefined;
let requestNumber = 0;

function calendarDate(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function monthEnd(): string {
  const first = new Date(month.value + '-01T12:00:00');
  first.setMonth(first.getMonth() + 1, 0);
  return calendarDate(first);
}

function row(entry: ReadingEntry): HTMLLIElement {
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
  edit.addEventListener('click', () => openEditor(entry));
  item.append(body, edit);
  return item;
}

function isSnapshot(value: unknown): value is JournalSnapshot {
  return isObject(value) && typeof value.journalId === 'string' &&
    Number.isSafeInteger(value.revision) && Array.isArray(value.entries) && value.entries.every(isEntry);
}

function endSession(): void {
  ++requestNumber;
  snapshot = draft = undefined;
  entries.replaceChildren();
  if (editor.open) editor.close();
  signOut.hidden = toolbar.hidden = empty.hidden = retry.hidden = true;
  signIn.hidden = false;
  status.textContent = 'Your session ended. Sign in to reopen your journal.';
}

async function load(): Promise<JournalSnapshot | undefined> {
  const request = ++requestNumber;
  snapshot = undefined;
  entries.replaceChildren();
  empty.hidden = retry.hidden = signIn.hidden = true;
  add.disabled = true;
  previous.disabled = month.value === month.min;
  next.disabled = month.value === month.max;
  status.textContent = 'Loading journal…';
  const range = new URLSearchParams({ from: month.value + '-01', to: monthEnd() });
  try {
    const response = await fetch('/api/journal?' + range, { cache: 'no-store', mode: 'same-origin' });
    if (request !== requestNumber) return;
    if (response.status === 401) {
      endSession();
      return;
    }
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (!isSnapshot(data)) throw new Error();
    if (request !== requestNumber) return;
    snapshot = data;
    signOut.hidden = toolbar.hidden = false;
    entries.replaceChildren(...data.entries.map(row));
    empty.hidden = data.entries.length > 0;
    add.disabled = false;
    status.textContent = '';
    return data;
  } catch {
    if (request !== requestNumber) return;
    status.textContent = 'Couldn’t load your journal.';
    retry.hidden = false;
  }
}

function shiftMonth(offset: number): void {
  const first = new Date(month.value + '-01T12:00:00');
  first.setMonth(first.getMonth() + offset);
  month.value = calendarDate(first).slice(0, 7);
  void load();
}

function openEditor(entry?: ReadingEntry): void {
  if (!snapshot) return;
  draft = { id: entry?.id ?? crypto.randomUUID(), revision: snapshot.revision, journalId: snapshot.journalId };
  element('editor-title').textContent = entry ? 'Edit entry' : 'New entry';
  book.value = entry?.title ?? '';
  note.value = entry?.note ?? '';
  const today = calendarDate(new Date());
  day.value = entry?.date ?? (today.startsWith(month.value) ? today : month.value + '-01');
  saveStatus.textContent = '';
  editor.showModal();
}

async function submit(): Promise<void> {
  if (!draft || save.disabled) return;
  const { id, journalId, revision } = draft;
  const entry = { id, title: book.value.trim(), note: note.value, date: day.value };
  if (!entry.title) { book.setCustomValidity('Enter a book title.'); book.reportValidity(); return; }
  save.disabled = cancel.disabled = true;
  saveStatus.textContent = 'Saving…';
  try {
    const response = await fetch('/api/journal', {
      method: 'PUT', mode: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ journalId, revision, entry }),
    });
    if (response.status === 401) {
      endSession();
      return;
    }
    if (response.status === 409) {
      const latest = await load();
      if (!editor.open) return;
      if (!latest) { saveStatus.textContent = 'Couldn’t refresh your journal. Your draft is still here.'; return; }
      if (latest.journalId !== journalId) {
        editor.close();
        status.textContent = 'Your account changed. Reopen an entry to edit it.';
        return;
      }
      draft.revision = latest.revision;
      saveStatus.textContent = 'Your journal changed. Cancel to review the latest entries, or save again to use this draft.';
      return;
    }
    if (!response.ok) throw new Error();
    month.value = entry.date.slice(0, 7);
    editor.close();
    await load();
    if (snapshot) status.textContent = 'Entry saved.';
  } catch {
    saveStatus.textContent = 'Couldn’t confirm this save. Your draft is still here. Try again.';
  } finally {
    cancel.disabled = save.disabled = false;
  }
}

month.value = calendarDate(new Date()).slice(0, 7);
month.addEventListener('change', () => {
  if (month.value && month.validity.valid) void load();
  else { month.value = calendarDate(new Date()).slice(0, 7); void load(); }
});
previous.addEventListener('click', () => shiftMonth(-1));
next.addEventListener('click', () => shiftMonth(1));
add.addEventListener('click', () => openEditor());
retry.addEventListener('click', () => void load());
cancel.addEventListener('click', () => editor.close());
book.addEventListener('input', () => book.setCustomValidity(''));
editor.addEventListener('cancel', event => { if (save.disabled) event.preventDefault(); });
editor.addEventListener('close', () => { draft = undefined; form.reset(); book.setCustomValidity(''); });
form.addEventListener('submit', event => { event.preventDefault(); void submit(); });
void load();
