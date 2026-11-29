import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildPage } from "../scripts/build.ts";
import {
  changedSince,
  entriesIn,
  isEntry,
  type ReadingEntry,
} from "../src/domain/entry.ts";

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

test("an edit waits when the saved entry changed underneath it", () => {
  assert.equal(changedSince(dune, { ...dune }), false);
  assert.equal(changedSince(undefined, undefined), false);
  for (const saved of [
    { ...dune, title: "Dune Messiah" },
    { ...dune, note: "42 pages" },
    { ...dune, date: "2026-01-19" },
    undefined,
  ]) {
    assert.equal(changedSince(dune, saved), true, JSON.stringify(saved));
  }
  assert.equal(changedSince(undefined, dune), true);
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

test("the built page is one self-contained artifact file", async () => {
  const page = await buildPage();
  assert.match(page, /^<title>[^<]+<\/title>/);
  assert.doesNotMatch(page, /<!doctype|<(?:html|head|body)[\s>]/i);
  assert.doesNotMatch(page, /<script[^>]*\ssrc=|<link\s|https?:\/\//i);
  assert.match(page, /data\/users\//, "The script is bundled into the page");
  assert.doesNotMatch(page, /Dune|2026-01-18/, "The page ships no records");
  assert.ok(page.length < 100_000);
});
