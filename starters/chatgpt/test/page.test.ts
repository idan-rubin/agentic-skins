import assert from "node:assert/strict";
import { test } from "node:test";
import { collectAssets } from "../scripts/assets.ts";
import { entryLimits } from "../src/domain/entry.ts";
import { el, render } from "../src/web/element.ts";

test("the renderer escapes text and attributes and preserves HTML boolean semantics", () => {
  const control = el("input", { title: 'A "quote" & <tag>', disabled: false, required: true });
  const html = render(el("label", {}, "Text < & >", control));
  assert.equal(html, '<label>Text &lt; &amp; &gt;<input title="A &quot;quote&quot; &amp; &lt;tag&gt;" required></label>');
  assert.throws(() => render(el("input", {}, "unexpected child")), /cannot contain children/);
  assert.throws(() => render(el("a", { "bad name": "x" })), /Invalid attribute name/);
});

test("the public page works without scripts and the journal loads its own assets", async () => {
  const assets = await collectAssets();
  const home = assets["/home.html"]![1];
  const journal = assets["/journal.html"]![1];
  for (const page of [home, journal]) {
    assert.match(page, /^<!doctype html>/i);
    assert.match(page, /href="\/styles\.css"/);
    assert.doesNotMatch(page, /<style\b|\sstyle=/i);
  }
  assert.match(home, /href="\/journal"/);
  assert.doesNotMatch(home, /<script\b|<dialog\b|id="entries"/);
  assert.match(journal, /<script type="module" src="\/journal\.js"><\/script>/);
  assert.match(journal, /id="sign-in"/);
  assert.match(journal, /id="sign-out"/);
  assert.match(journal, /id="editor" aria-labelledby="editor-title"/);
  assert.ok(journal.includes('id="book" maxlength="' + entryLimits.title + '"'));
  assert.ok(journal.includes('maxlength="' + entryLimits.note + '"'));
  assert.match(assets["/styles.css"]![0], /^text\/css/);
  assert.match(assets["/journal.js"]![0], /^text\/javascript/);
  assert.ok(assets["/journal.js"]![1].includes("/api/journal"));
});
