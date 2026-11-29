import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { Window, type HTMLButtonElement, type HTMLInputElement } from 'happy-dom';
import { buildPage } from '../scripts/build.ts';
import { readEntry } from '../src/domain/corrections.ts';

const page = await buildPage();
const initial = { date: '2026-01-18', title: ' Dune ', note: '40' };

async function editor(t: TestContext, canWrite: boolean | null = true) {
  const window = new Window();
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.body.innerHTML = page;
  const data: Record<string, unknown> = { ...initial };
  const writes: Record<string, unknown>[] = [];
  const store = {
    beforeUpdate() {},
    afterUpdate() {},
    get: async () => ({ exists: true, data: () => ({ ...data }), metadata: { fromCache: false } }),
    async update(patch: Record<string, unknown>) {
      writes.push(patch);
      store.beforeUpdate();
      Object.assign(data, patch);
      publish();
      store.afterUpdate();
    },
  };
  let publish!: () => void;
  const collection = {
    doc: () => store,
    onSnapshot(next: (snapshot: unknown) => void) {
      publish = () => next({ docs: [{ id: 'book', data: () => ({ ...data }) }], metadata: { fromCache: false } });
      publish();
    },
  };
  const db = { doc: () => ({ collection: () => collection }) };
  const user = { id: async () => 'reader', can: async () => canWrite };
  const claude = { use: async (name: string) => name === 'db' ? db : user };
  runInNewContext(document.querySelector('script')!.textContent, { document, window: { claude }, crypto, setTimeout, clearTimeout });
  await setImmediate();
  const month = document.querySelector<HTMLInputElement>('input[type=month]')!;
  month.value = '2026-01';
  month.dispatchEvent(new window.Event('change'));
  const form = document.querySelector('form')!;
  return {
    document, data, writes, store, month, publish,
    open: () => document.querySelector<HTMLButtonElement>('li button')!.click(),
    async submit() {
      form.dispatchEvent(new window.Event('submit', { cancelable: true }));
      await setImmediate();
    },
  };
}

test('a note edit preserves the original title and follows a date changed in chat', async t => {
  const ui = await editor(t);
  ui.open();
  ui.document.querySelector('textarea')!.value = '42';
  ui.data.date = '2026-02-01';
  await ui.submit();
  assert.equal(ui.data.title, initial.title);
  assert.equal(readEntry(ui.data)!.note, '42');
  assert.equal(ui.month.value, '2026-02');
  assert.equal(ui.writes.length, 1);
  assert.ok(!Object.hasOwn(ui.writes[0]!, 'title'));
  assert.ok(!Object.hasOwn(ui.writes[0]!, 'date'));
});

test('retry reports the stored result when chat has already replaced the page edit', async t => {
  const ui = await editor(t);
  ui.open();
  ui.document.querySelector<HTMLInputElement>('input[type=date]')!.value = '2026-02-01';
  ui.store.afterUpdate = () => { throw new Error('Lost acknowledgement'); };
  await ui.submit();
  const marker = Object.keys(ui.data).find(key => key.startsWith('edit_date_'))!;
  assert.ok(marker);
  ui.data[marker] = null;
  ui.data.date = '2026-03-01';
  ui.publish();
  await ui.submit();
  assert.equal(ui.writes.length, 1);
  assert.equal(ui.month.value, '2026-03');
  assert.equal(ui.document.querySelector('li time')!.getAttribute('datetime'), ui.data.date);
  assert.match(ui.document.querySelector('#status')!.textContent, /changed|later|replaced/i);
});

test('read-only viewers can browse without being offered an editor', async t => {
  const ui = await editor(t, false);
  assert.equal(ui.document.querySelector('li h2')!.textContent, initial.title);
  assert.equal(ui.document.querySelector('li button'), null);
  assert.ok(ui.document.querySelector('#new')!.hasAttribute('hidden'));
  assert.match(ui.document.querySelector('#status')!.textContent, /read.only/i);
});

test('a refused write keeps the draft available to copy and disables retries', async t => {
  const ui = await editor(t, null);
  ui.store.update = async () => { throw Object.assign(new Error('Permission denied'), { code: 'invalid_argument' }); };
  ui.open();
  const note = ui.document.querySelector('textarea')!;
  note.value = 'keep this draft';
  await ui.submit();
  assert.equal(note.value, 'keep this draft');
  assert.ok(ui.document.querySelector('dialog')!.open);
  assert.ok(ui.document.querySelector('#save')!.hasAttribute('disabled'));
  assert.ok(!ui.document.querySelector('#cancel')!.hasAttribute('disabled'));
  assert.match(ui.document.querySelector('#save-status')!.textContent, /read.only|permission/i);
  assert.ok(!ui.document.querySelector('#save-status')!.textContent.includes('Retry'));
});

test('a plain update made while the editor is open survives a stale save', async t => {
  const ui = await editor(t);
  ui.open();
  ui.document.querySelector('textarea')!.value = '42';
  ui.store.beforeUpdate = () => { ui.data.note = '41'; };
  await ui.submit();
  const current = readEntry(ui.data)!;
  assert.deepEqual(current.state.note.choices.toSorted(), ['41', '42']);
  assert.match(ui.document.querySelector('li button')!.textContent, /Review conflicting edits/);
});
