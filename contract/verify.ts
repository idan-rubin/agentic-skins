import assert from "node:assert/strict";

export type TestUser = "alice" | "bob";
export type Channel = "web" | "chat";

/**
 * Supply the production request handlers with disposable storage and two test
 * identities at the host boundary. Each user writes the same stable record ID.
 */
export interface SkinAdapter<Snapshot> {
  publicPage(): Promise<Response>;
  guestRead(channel: Channel): Promise<Response>;
  listedTools(): Promise<readonly string[]>;
  readTool: string;
  writeTool: string;
  /** Optionally return a replay of this exact write, including its original revision or source reference. */
  createInChat(user: TestUser, text: string): Promise<void | (() => Promise<void>)>;
  readInChat(user: TestUser): Promise<readonly string[]>;
  readOnWeb(user: TestUser): Promise<Snapshot>;
  recordTexts(snapshot: Snapshot): readonly string[];
  /** Save the first record in an empty snapshot or correct the existing test record. */
  editOnWeb(user: TestUser, snapshot: Snapshot, text: string): Promise<Response>;
}

export async function verifySkin<Snapshot>(app: SkinAdapter<Snapshot>): Promise<void> {
  const page = await app.publicPage();
  assert.equal(page.status, 200, "A guest can reach the public entry point");
  assert.match(page.headers.get("content-type") ?? "", /text\/html/i);
  assert.ok((await page.text()).trim().length > 0, "The public entry renders content");
  const tools = await app.listedTools();
  assert.ok(tools.includes(app.readTool), "The MCP server advertises the read tool");
  assert.ok(tools.includes(app.writeTool), "The MCP server advertises the write tool");
  for (const channel of ["web", "chat"] as const) {
    const denied = await app.guestRead(channel);
    assert.equal(denied.status, 401, `An anonymous ${channel} read must require sign-in`);
    assert.match(denied.headers.get("cache-control") ?? "", /no-store/i);
  }

  const first = "First journal entry";
  const corrected = "Corrected entry A-173";
  const other = "Separate entry B-824";
  const emptyAlice = await app.readOnWeb("alice");
  const emptyBob = await app.readOnWeb("bob");
  assert.deepEqual(app.recordTexts(emptyAlice), []);
  assert.deepEqual(app.recordTexts(emptyBob), []);
  const switchedFirst = await app.editOnWeb("alice", emptyBob, other);
  assert.equal(switchedFirst.status, 409, "Switching accounts invalidates a pending first edit");
  assert.deepEqual(app.recordTexts(await app.readOnWeb("alice")), []);
  assert.deepEqual(app.recordTexts(await app.readOnWeb("bob")), []);
  const firstWebSave = await app.editOnWeb("bob", emptyBob, other);
  assert.ok(firstWebSave.ok, `First edit in the original account failed with HTTP ${firstWebSave.status}`);
  assert.deepEqual(await app.readInChat("bob"), [other]);
  assert.deepEqual(app.recordTexts(await app.readOnWeb("alice")), [], "Alice’s journal stays empty after Bob saves");

  const replay = await app.createInChat("alice", first);
  const initial = await app.readOnWeb("alice");
  assert.deepEqual(app.recordTexts(initial), [first], "A chat write appears on the web");

  // Both accounts have made one edit. A pending form still belongs to its original account.
  const switched = await app.editOnWeb("bob", initial, "Wrong account");
  assert.equal(switched.status, 409, "Switching accounts invalidates an open edit");
  assert.deepEqual(await app.readInChat("bob"), [other]);

  await app.createInChat("alice", first);
  const before = await app.readOnWeb("alice");
  assert.deepEqual(app.recordTexts(before), [first], "A retried chat write produces one record");

  const saved = await app.editOnWeb("alice", before, corrected);
  assert.ok(saved.ok, `Website correction failed with HTTP ${saved.status}`);
  assert.deepEqual(await app.readInChat("alice"), [corrected], "Chat must read the web correction");
  if (replay) {
    // A lost acknowledgement can cause a late retry after the user has fixed the record.
    await replay();
    assert.deepEqual(await app.readInChat("alice"), [corrected], "A delayed chat retry must preserve the correction");
    assert.deepEqual(app.recordTexts(await app.readOnWeb("alice")), [corrected]);
  }
  const stale = await app.editOnWeb("alice", before, "Stale overwrite");
  assert.equal(stale.status, 409, "An outdated edit must be rejected");
  assert.deepEqual(app.recordTexts(await app.readOnWeb("alice")), [corrected]);
  assert.deepEqual(app.recordTexts(await app.readOnWeb("bob")), [other]);
  assert.deepEqual(await app.readInChat("bob"), [other]);

  const guestPage = await (await app.publicPage()).text();
  assert.ok(!guestPage.includes(corrected) && !guestPage.includes(other), "Public HTML contains private records");
}
