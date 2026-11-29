import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { Window, type HTMLInputElement, type HTMLButtonElement } from "happy-dom";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";
import { buildPage, buildSkill } from "../scripts/build.ts";
import { correction, readEntry } from "../src/domain/corrections.ts";
import {
  entriesIn,
  isEntry,
  type ReadingEntry,
} from "../src/domain/entry.ts";

const changeId = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const dune: ReadingEntry = { date: "2026-01-18", title: "Dune", note: "" };

test("an entry is a dated title with an optional note", () => {
  for (const entry of [
    dune,
    { ...dune, note: "40 pages" },
    { ...dune, date: "1000-01-01" },
    { ...dune, date: "9999-12-31" },
    { ...dune, title: "a".repeat(200), note: "b".repeat(2000) },
    { ...dune, source: "saved from chat" },
  ]) {
    assert.ok(isEntry(entry), JSON.stringify(entry).slice(0, 80));
  }
  for (const entry of [
    null,
    "Dune",
    [dune],
    { ...dune, date: "2026-02-30" },
    { ...dune, date: "0999-12-31" },
    { ...dune, date: "2026-1-18" },
    { ...dune, title: " " },
    { ...dune, title: "a".repeat(201) },
    { ...dune, note: "b".repeat(2001) },
    { date: dune.date, title: dune.title },
    { ...dune, note: null },
  ]) {
    assert.ok(!isEntry(entry), JSON.stringify(entry).slice(0, 80));
  }
});

test("a month shows its own entries, newest first", () => {
  const entries = new Map([
    ["b", { ...dune, date: "2026-01-18", title: "Second by ID" }],
    ["c", { ...dune, date: "2026-01-02", title: "Earlier" }],
    ["a", { ...dune, date: "2026-01-18", title: "First by ID" }],
    ["d", { ...dune, date: "2026-02-01", title: "Next month" }],
    ["e", { ...dune, date: "2026-11-30", title: "Not January" }],
  ]);
  assert.deepEqual(
    entriesIn(entries, "2026-01").map(([id]) => id),
    ["a", "b", "c"],
  );
  assert.deepEqual(entriesIn(entries, "2026-03"), []);
});

test("a delayed page save merges independent edits and preserves unknown fields", () => {
  const stored = { ...dune, source: "chat", edit_note_source: { base: "", value: "metadata" } };
  const changes = correction(readEntry(stored)!, { ...dune, note: "40 pages" }, changeId(1));
  const latest = { ...stored, title: "Dune Messiah", ...changes };
  const entry = readEntry(latest)!;
  assert.deepEqual([entry.title, entry.note, latest.source], ["Dune Messiah", "40 pages", "chat"]);
  assert.deepEqual(Object.keys(changes), ["edit_note_" + changeId(1)]);
  assert.deepEqual(correction(entry, entry, changeId(2)), {});
});

test("concurrent changes to the same field survive until the user resolves them", () => {
  const opened = readEntry(dune)!;
  const first = correction(opened, { ...dune, note: "40" }, changeId(3));
  const second = correction(opened, { ...dune, note: "41" }, changeId(4));
  const record = { ...dune, ...first, ...second, note: "42" };
  const conflicted = readEntry(record)!;
  assert.deepEqual(conflicted.state.note.choices, ["40", "41", "42"]);
  const resolution = correction(conflicted, { ...dune, note: "42" }, changeId(5));
  assert.deepEqual(readEntry({ ...record, ...resolution })!.state.note.choices, ["42"]);
  const late = correction(opened, { ...dune, note: "43" }, changeId(6));
  assert.deepEqual(new Set(readEntry({ ...record, ...resolution, ...late })!.state.note.choices), new Set(["42", "43"]));
});

test("reverting a page edit to the base value still records an explicit choice", () => {
  const first = correction(readEntry(dune)!, { ...dune, note: "40" }, changeId(3));
  const opened = readEntry({ ...dune, ...first })!;
  const revert = correction(opened, dune, changeId(7));
  const late = correction(opened, { ...dune, note: "41" }, changeId(8));
  assert.deepEqual(readEntry({ ...dune, ...first, ...revert, ...late })!.state.note.choices, ["", "41"]);
});

test("the page accepts the entry the operator skill teaches", () => {
  const skill = readFileSync(
    new URL("../skills/__SKIN_SLUG__/SKILL.md", import.meta.url),
    "utf8",
  );
  const example = /```json\n([\s\S]*?)```/.exec(skill)?.[1];
  assert.ok(example, "The skill shows an example entry");
  assert.ok(isEntry(JSON.parse(example)));
  assert.match(skill, /data\/users\/me\/journal\/entries/);
});

test("the built page is one self-contained artifact file", async t => {
  const page = await buildPage();
  assert.match(page, /^<title>[^<]+<\/title>/);
  assert.doesNotMatch(page, /<!doctype|<(?:html|head|body)[\s>]/i);
  assert.doesNotMatch(page, /<script[^>]*\ssrc=|<link\s|https?:\/\//i);
  assert.match(page, /data\/users\//, "The script is bundled into the page");
  const window = new Window();
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.body.innerHTML = page;
  assert.equal(document.querySelector("#entries")!.childElementCount, 0);
  assert.ok(page.length < 100_000);
});

test("a listener error clears the editor and blocks late snapshots and save acknowledgements", async t => {
  const window = new Window();
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.body.innerHTML = await buildPage();
  const snapshot = {
    docs: [{ id: "book", data: () => dune }],
    metadata: { fromCache: false },
  };
  let publish!: (value: typeof snapshot) => void;
  let fail!: () => void;
  let writes = 0;
  let finishWrite!: () => void;
  const journal = {
    onSnapshot(next: typeof publish, error: () => void) {
      publish = next;
      fail = error;
      next(snapshot);
    },
    doc: () => ({
      update() {
        writes++;
        return new Promise<void>(resolve => { finishWrite = resolve; });
      },
    }),
  };
  const claude = {
    use: async (name: string) => name === "db"
      ? { doc: () => ({ collection: () => journal }) }
      : { id: async () => "reader" },
  };
  runInNewContext(document.querySelector("script")!.textContent, {
    document, window: { claude }, crypto, setTimeout, clearTimeout,
  });
  await setImmediate();
  const month = document.querySelector<HTMLInputElement>("#period")!;
  month.value = dune.date.slice(0, 7);
  month.dispatchEvent(new window.Event("change"));
  document.querySelector<HTMLButtonElement>("li button")!.click();
  const note = document.querySelector("textarea")!;
  note.value = "Unsaved note";
  document.querySelector("form")!.dispatchEvent(new window.Event("submit", { cancelable: true }));
  assert.equal(writes, 1);

  fail();
  publish(snapshot);
  finishWrite();
  await setImmediate();
  month.dispatchEvent(new window.Event("change"));
  document.querySelector<HTMLButtonElement>("#next")!.click();
  assert.equal(document.querySelector("#entries")!.childElementCount, 0);
  assert.equal(document.querySelector("dialog")!.open, false);
  assert.equal(note.value, "");
  assert.ok(document.querySelector<HTMLButtonElement>("#new")!.disabled);
  assert.equal(window.getComputedStyle(document.querySelector("#toolbar")!).display, "none");
  assert.match(document.querySelector("#status")!.textContent, /unavailable/);
});

test("the uploadable ZIP contains the skill folder and the exact built files", async t => {
  const dir = await mkdtemp(join(tmpdir(), "journal-skill-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await buildSkill(pathToFileURL(dir + "/"));
  const files = unzipSync(await readFile(join(dir, "__SKIN_SLUG__.zip")));
  const paths = ["__SKIN_SLUG__/SKILL.md", "__SKIN_SLUG__/journal.html"];
  assert.deepEqual(Object.keys(files).filter(path => !path.endsWith("/")).sort(), paths);
  for (const path of paths) assert.deepEqual(Buffer.from(files[path]!), await readFile(join(dir, path)));
});
