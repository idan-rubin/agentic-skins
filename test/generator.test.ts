import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createSkin, providers } from "../scripts/create-skin.ts";

const run = promisify(execFile);
const factory = fileURLToPath(new URL("../", import.meta.url));
const script = join(factory, "scripts", "create-skin.ts");

async function workspace(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "agentic-skins-generator-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test("ChatGPT and Claude each have a starter", async () => {
  const available = await providers();
  for (const name of ["chatgpt", "claude"]) assert.ok(available.includes(name), name);
});

for (const provider of await providers()) {
  test(`the CLI produces a named standalone ${provider} starter from another working directory`, async t => {
    const dir = await workspace(t);
    await run(process.execPath, [script, "reading-room", "--provider", provider], { cwd: dir });
    const target = join(dir, "reading-room");
    const read = (path: string) => readFile(join(target, path), "utf8");
    assert.equal(JSON.parse(await read("package.json")).name, "reading-room");
    assert.match(await read("skills/reading-room/SKILL.md"), /name: "reading-room"\n/);
    assert.match(await read("skills/reading-room/SKILL.md"), /Reading Room/);
    const { version } = JSON.parse(await readFile(join(factory, "package.json"), "utf8"));
    assert.deepEqual(JSON.parse(await read(".agentic-skins.json")), { generator: "agentic-skins", version, provider });
    const contract = join(target, "test/contract/verify.ts");
    if (existsSync(join(factory, "starters", provider, "test/contract.test.ts"))) {
      assert.equal(await readFile(contract, "utf8"), await readFile(join(factory, "contract/verify.ts"), "utf8"));
    } else {
      assert.ok(!existsSync(contract));
    }
    for (const entry of await readdir(target, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) assert.doesNotMatch(await readFile(join(entry.parentPath, entry.name), "utf8"), /__SKIN_[A-Z]+__/, entry.name);
    }
    if (provider === "chatgpt" || provider === "claude") {
      assert.match(await read("src/web/page.ts"), /from ["']\.\/element\.ts["']/);
      assert.ok((await read("public/styles.css")).trim());
      const sourceCheck = join(target, "scripts/check-source.ts");
      await run(process.execPath, [sourceCheck], { cwd: target });
      for (const name of ["fallback.html", "logic.JS", "styles.scss"]) {
        const path = join(target, "public", name);
        await writeFile(path, "should be rejected");
        await assert.rejects(run(process.execPath, [sourceCheck], { cwd: target }), /Use TypeScript/);
        await rm(path);
      }
      await mkdir(join(target, "dist"));
      await writeFile(join(target, "dist", "index.html"), "generated");
      await run(process.execPath, [sourceCheck], { cwd: target });
      await rm(join(target, "dist"), { recursive: true });
    }
    const files = await readdir(target);
    assert.ok(!files.includes("node_modules") && !files.includes(".git") && !files.includes(".local") && !files.includes("dist"));
  });
}

test("the CLI asks for a provider that has a starter", async t => {
  const dir = await workspace(t);
  for (const args of [["reading-room"], ["reading-room", "--provider", "another"], ["reading-room", "--unknown"]]) {
    await assert.rejects(run(process.execPath, [script, ...args], { cwd: dir }), /chatgpt/);
  }
  await assert.rejects(createSkin("books", "another", join(dir, "never-created")), /provider/);
  assert.deepEqual(await readdir(dir), []);
});

test("reserved skill names are rejected only for Claude", async t => {
  const dir = await workspace(t);
  for (const slug of ["claude-journal", "my-anthropic-notes"]) {
    await assert.rejects(run(process.execPath, [script, slug, "--provider", "claude"], { cwd: dir }), /skill names/);
  }
  assert.deepEqual(await readdir(dir), []);
  await createSkin("claude-journal", "chatgpt", join(dir, "chatgpt"));
});

test("concurrent generators cannot replace an existing project", async t => {
  const dir = await workspace(t);
  const target = join(dir, "project");
  const attempts = await Promise.allSettled([createSkin("books", "chatgpt", target), createSkin("books", "chatgpt", target)]);
  assert.equal(attempts.filter(attempt => attempt.status === "fulfilled").length, 1);
  await writeFile(join(target, "keep.txt"), "user work");
  await assert.rejects(createSkin("music", "chatgpt", target), /already exists/);
  assert.equal(await readFile(join(target, "keep.txt"), "utf8"), "user work");
  const empty = join(dir, "empty");
  await mkdir(empty);
  await assert.rejects(createSkin("books", "chatgpt", empty), /already exists/);
  assert.deepEqual(await readdir(empty), []);
});

test("invalid names and recursive destinations fail before writing", async t => {
  const dir = await workspace(t);
  for (const slug of ["", "../books", "Books", "-books", "book--notes", "a".repeat(64)]) {
    await assert.rejects(createSkin(slug, "chatgpt", join(dir, "never-created")), /slug/);
  }
  assert.deepEqual(await readdir(dir), []);
  for (const inside of ["chatgpt/nested", "claude/nested", "another"]) {
    await assert.rejects(createSkin("books", "chatgpt", join(factory, "starters", inside)), /outside/);
  }
});

test("a broken starter leaves no partial generated project", async t => {
  const dir = await workspace(t);
  const fixture = join(dir, "broken");
  await mkdir(join(fixture, "scripts"), { recursive: true });
  await cp(script, join(fixture, "scripts/create-skin.ts"));
  await mkdir(join(fixture, "starters/demo/test"), { recursive: true });
  await writeFile(join(fixture, "starters/demo/source.ts"), "export {};");
  // This starter adapts the shared contract, but the kit around it has none to copy.
  await writeFile(join(fixture, "starters/demo/test/contract.test.ts"), "export {};");
  await writeFile(join(fixture, "package.json"), JSON.stringify({ type: "module", version: "1.0.0" }));
  await assert.rejects(run(process.execPath, [join(fixture, "scripts/create-skin.ts"), "new-app", "--provider", "demo"], { cwd: dir }));
  assert.deepEqual(await readdir(dir), ["broken"]);
});

test("generation preserves binary assets and excludes local installation data", async t => {
  const dir = await workspace(t);
  const fixture = join(dir, "factory");
  for (const folder of ["scripts", "starters/demo/test", "starters/demo/.local", "starters/demo/.openai"]) {
    await mkdir(join(fixture, folder), { recursive: true });
  }
  await cp(script, join(fixture, "scripts/create-skin.ts"));
  await writeFile(join(fixture, "package.json"), JSON.stringify({ type: "module", version: "1.0.0" }));
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
  await writeFile(join(fixture, "starters/demo/logo.png"), png);
  await writeFile(join(fixture, "starters/demo/.local/notes.txt"), "local records");
  await writeFile(join(fixture, "starters/demo/.openai/hosting.json"), "{}");
  await writeFile(join(fixture, "starters/demo/.env"), "PRIVATE=value");
  await run(process.execPath, [join(fixture, "scripts/create-skin.ts"), "demo", "--provider", "demo"], { cwd: dir });
  assert.deepEqual(await readFile(join(dir, "demo/logo.png")), png);
  assert.deepEqual((await readdir(join(dir, "demo"))).sort(), [".agentic-skins.json", "logo.png", "test"]);
});
