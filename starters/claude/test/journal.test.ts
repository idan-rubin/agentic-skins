import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import {
  Window,
  type HTMLInputElement,
  type HTMLButtonElement,
} from "happy-dom";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";
import { buildPage, buildSkill } from "../scripts/build.ts";
import { correction, fields, readEntry } from "../src/domain/corrections.ts";
import { entriesIn, isEntry, type ReadingEntry } from "../src/domain/entry.ts";

const changeId = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const marker = (field: string, n: number) =>
  "edit_" + field + "_" + changeId(n);
const dune: ReadingEntry = { date: "2026-01-18", title: "Dune", note: "" };
const withNote = (note: string): ReadingEntry => ({ ...dune, note });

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

test("a correction sets its field and leaves the other fields alone", () => {
  const changes = correction(readEntry(dune)!, withNote("40"), changeId(1));
  assert.deepEqual(changes, { note: "40", [marker("note", 1)]: "40" });
  const record = { ...dune, title: "Dune Messiah", ...changes };
  const entry = readEntry(record)!;
  assert.deepEqual([entry.title, entry.note], ["Dune Messiah", "40"]);
  assert.deepEqual(correction(entry, entry, changeId(2)), {});
  const next = correction(entry, { ...entry, note: "41" }, changeId(2));
  assert.deepEqual(next, {
    note: "41",
    [marker("note", 1)]: null,
    [marker("note", 2)]: "41",
  });
  assert.deepEqual(readEntry({ ...record, ...next })!.state.note.choices, [
    "41",
  ]);
});

test("two edits to one field both survive until the user picks one", () => {
  const opened = readEntry(dune)!;
  const first = correction(opened, withNote("40"), changeId(1));
  const second = correction(opened, withNote("41"), changeId(2));
  const record = { ...dune, ...first, ...second };
  const conflicted = readEntry(record)!;
  assert.deepEqual(conflicted.state.note.choices, ["41", "40"]);
  const resolved = {
    ...record,
    ...correction(conflicted, withNote("41"), changeId(3)),
  };
  assert.deepEqual(readEntry(resolved)!.state.note.choices, ["41"]);
  const late = correction(opened, withNote("43"), changeId(4));
  assert.deepEqual(readEntry({ ...resolved, ...late })!.state.note.choices, [
    "43",
    "41",
  ]);
});

test("clearing a note is a correction like any other", () => {
  const first = correction(readEntry(dune)!, withNote("40"), changeId(1));
  const opened = readEntry({ ...dune, ...first })!;
  const cleared = correction(opened, dune, changeId(2));
  const late = correction(opened, withNote("41"), changeId(3));
  assert.deepEqual(
    readEntry({ ...dune, ...first, ...cleared, ...late })!.state.note.choices,
    ["41", ""],
  );
});

test("a plain write replaces earlier corrections, and only valid markers count", () => {
  const entry = readEntry({
    ...withNote("42"),
    [marker("note", 1)]: "40",
    [marker("note", 2)]: null,
    [marker("note", 3)]: 41,
    [marker("note", 4)]: "n".repeat(2001),
    [marker("date", 5)]: "2026-02-30",
    [marker("title", 6)]: " ",
    [marker("note", 7)]: "40",
    edit_note_source: "not a marker",
  })!;
  assert.deepEqual(
    fields.map((field) => entry.state[field]),
    [
      { keys: [], choices: ["Dune"] },
      { keys: [], choices: ["2026-01-18"] },
      { keys: [marker("note", 1), marker("note", 7)], choices: ["42"] },
    ],
  );
});

test("the page accepts the entry and the correction the operator skill teaches", () => {
  const skill = readFileSync(
    new URL("../skills/__SKIN_SLUG__/SKILL.md", import.meta.url),
    "utf8",
  );
  const [entry, update] = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map(
    ([, example]) => JSON.parse(example!) as Record<string, unknown>,
  );
  assert.ok(isEntry(entry), "The skill shows an example entry");
  assert.ok(update, "The skill shows an example correction");
  const corrected = readEntry({ ...entry, ...update })!;
  assert.equal(corrected.note, update.note);
  assert.equal(corrected.state.note.keys.length, 1);
  assert.match(skill, /data\/users\/me\/journal\/entries/);
});

test("the built page is one self-contained artifact file", async (t) => {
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

test("a listener error clears the editor and blocks late snapshots and save acknowledgements", async (t) => {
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
        return new Promise<void>((resolve) => {
          finishWrite = resolve;
        });
      },
    }),
  };
  const claude = {
    use: async (name: string) =>
      name === "db"
        ? { doc: () => ({ collection: () => journal }) }
        : { id: async () => "reader" },
  };
  runInNewContext(document.querySelector("script")!.textContent, {
    document,
    window: { claude },
    crypto,
    setTimeout,
    clearTimeout,
  });
  await setImmediate();
  const month = document.querySelector<HTMLInputElement>("#period")!;
  month.value = dune.date.slice(0, 7);
  month.dispatchEvent(new window.Event("change"));
  document.querySelector<HTMLButtonElement>("li button")!.click();
  const note = document.querySelector("textarea")!;
  note.value = "Unsaved note";
  document
    .querySelector("form")!
    .dispatchEvent(new window.Event("submit", { cancelable: true }));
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
  assert.equal(
    window.getComputedStyle(document.querySelector("#toolbar")!).display,
    "none",
  );
  assert.match(document.querySelector("#status")!.textContent, /unavailable/);
});

test("the uploadable ZIP contains the skill folder and the exact built files", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "journal-skill-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await buildSkill(pathToFileURL(dir + "/"));
  const files = unzipSync(await readFile(join(dir, "__SKIN_SLUG__.zip")));
  const paths = ["__SKIN_SLUG__/SKILL.md", "__SKIN_SLUG__/journal.html"];
  assert.deepEqual(
    Object.keys(files)
      .filter((path) => !path.endsWith("/"))
      .sort(),
    paths,
  );
  for (const path of paths)
    assert.deepEqual(
      Buffer.from(files[path]!),
      await readFile(join(dir, path)),
    );
});
