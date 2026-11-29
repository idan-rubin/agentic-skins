import assert from "node:assert/strict";
import { execFile } from "node:child_process";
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

async function files(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
}

for (const [provider, { name, host, signIn }] of Object.entries(providers)) {
  test(`the CLI produces a named standalone starter for ${name} from another working directory`, async t => {
    const dir = await workspace(t);
    await run(process.execPath, [script, "reading-room", "--provider", provider], { cwd: dir });
    const target = join(dir, "reading-room");
    const read = (path: string) => readFile(join(target, path), "utf8");
    assert.equal(JSON.parse(await read("package.json")).name, "reading-room");
    assert.match(await read("skills/reading-room/SKILL.md"), /name: "reading-room"\n/);
    assert.match(await read("skills/reading-room/SKILL.md"), /Reading Room/);
    assert.equal(await read("test/contract/verify.ts"), await readFile(join(factory, "contract/verify.ts"), "utf8"));
    const { version } = JSON.parse(await readFile(join(factory, "package.json"), "utf8"));
    assert.deepEqual(JSON.parse(await read(".agentic-skins.json")), { generator: "agentic-skins", version, provider });
    assert.ok((await read("src/server/host.ts")).includes(`chosenHost: HostFactory = hosts.${host};`));
    assert.ok((await read("public/home.html")).includes(`in ${name}.`));
    assert.ok((await read("public/journal.html")).includes(`>${signIn}</a>`));
    for (const file of await files(target)) {
      assert.doesNotMatch(await readFile(file, "utf8"), /__[A-Z]+(?:_[A-Z]+)*__/, file);
    }
    const entries = await readdir(target);
    assert.ok(!entries.includes("node_modules") && !entries.includes(".git") && !entries.includes(".local") && !entries.includes("dist"));
  });
}

test("the CLI asks for a provider it knows", async t => {
  const dir = await workspace(t);
  for (const args of [["reading-room"], ["reading-room", "--provider", "another"], ["reading-room", "--unknown"]]) {
    await assert.rejects(run(process.execPath, [script, ...args], { cwd: dir }), /chatgpt/);
  }
  await assert.rejects(createSkin("books", "another", join(dir, "never-created")), /provider/);
  assert.deepEqual(await readdir(dir), []);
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
  await assert.rejects(createSkin("books", "chatgpt", join(factory, "template", "nested")), /outside/);
});

test("a broken template leaves no partial generated project", async t => {
  const dir = await workspace(t);
  const fixture = join(dir, "broken");
  await mkdir(join(fixture, "scripts"), { recursive: true });
  await cp(script, join(fixture, "scripts/create-skin.ts"));
  await mkdir(join(fixture, "template/test"), { recursive: true });
  await writeFile(join(fixture, "template/source.ts"), "export {};");
  await writeFile(join(fixture, "package.json"), JSON.stringify({ type: "module", version: "1.0.0" }));
  await assert.rejects(run(process.execPath, [join(fixture, "scripts/create-skin.ts"), "new-app", "--provider", "chatgpt"], { cwd: dir }));
  assert.deepEqual(await readdir(dir), ["broken"]);
});

test("generation preserves binary assets and excludes local installation data", async t => {
  const dir = await workspace(t);
  const fixture = join(dir, "factory");
  for (const folder of ["scripts", "contract", "template/test", "template/.local", "template/.openai"]) {
    await mkdir(join(fixture, folder), { recursive: true });
  }
  await cp(script, join(fixture, "scripts/create-skin.ts"));
  await writeFile(join(fixture, "package.json"), JSON.stringify({ type: "module", version: "1.0.0" }));
  await writeFile(join(fixture, "contract/verify.ts"), "export {};");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
  await writeFile(join(fixture, "template/logo.png"), png);
  await writeFile(join(fixture, "template/.local/notes.txt"), "local records");
  await writeFile(join(fixture, "template/.openai/hosting.json"), "{}");
  await writeFile(join(fixture, "template/.env"), "PRIVATE=value");
  await run(process.execPath, [join(fixture, "scripts/create-skin.ts"), "demo", "--provider", "chatgpt"], { cwd: dir });
  assert.deepEqual(await readFile(join(dir, "demo/logo.png")), png);
  assert.deepEqual((await readdir(join(dir, "demo"))).sort(), [".agentic-skins.json", "logo.png", "test"]);
});
