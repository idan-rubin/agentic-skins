import assert from "node:assert/strict";
import { test } from "node:test";
import { openDatabase } from "../scripts/sqlite.ts";
import type { JournalSnapshot } from "../src/domain/entry.ts";
import { createWorker } from "../src/server/worker.ts";
import { pages } from "../src/web/page.ts";
import { verifySkin, type TestUser } from "./contract/verify.ts";

const origin = "https://reading-test.example.chatgpt.site";
const date = "2026-01-18";
const range = { from: date, to: date };
const api = "/api/journal";
const query = api + "?" + new URLSearchParams(range);

function fixture() {
  const DB = openDatabase();
  const worker = createWorker(pages);
  function request(
    user: TestUser | null,
    path: string,
    method = "GET",
    body?: object,
    requestOrigin: string | null = origin,
  ) {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (requestOrigin !== null) headers.set("Origin", requestOrigin);
    if (user) {
      headers.set("oai-authenticated-user-id", user);
      headers.set("oai-authenticated-user-email", user + "@example.invalid");
    }
    return worker.fetch(
      new Request(origin + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { DB },
    );
  }
  function rpc(user: TestUser | null, method: string, params = {}) {
    return request(user, "/mcp", "POST", {
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    });
  }
  function call(user: TestUser | null, name: string, args: object) {
    return rpc(user, "tools/call", { name, arguments: args });
  }
  return { request, rpc, call, close: () => DB.close() };
}

async function toolResult<T>(response: Response): Promise<T> {
  const packet = await response.json();
  assert.equal(response.status, 200);
  assert.ok(!packet.error && !packet.result.isError, JSON.stringify(packet));
  return packet.result.structuredContent;
}

function update(snapshot: JournalSnapshot, title: string) {
  return {
    journalId: snapshot.journalId,
    revision: snapshot.revision,
    entry: { id: "same-stable-id", date, title, note: "" },
  };
}

test("the website and ChatGPT implement the shared skin contract", async (t) => {
  const { request, rpc, call, close } = fixture();
  t.after(close);
  const readOnWeb = async (user: TestUser): Promise<JournalSnapshot> => {
    const response = await request(user, query);
    assert.equal(response.status, 200);
    return response.json();
  };
  const read = async (user: TestUser) =>
    toolResult<JournalSnapshot>(await call(user, "get_journal", range));
  await verifySkin<JournalSnapshot>({
    publicPage: () => request(null, "/"),
    guestRead: (channel) =>
      channel === "web"
        ? request(null, query)
        : call(null, "get_journal", range),
    listedTools: async () =>
      (await (await rpc(null, "tools/list")).json()).result.tools.map(
        (tool: { name: string }) => tool.name,
      ),
    readTool: "get_journal",
    writeTool: "save_entry",
    createInChat: async (user, text) => {
      const args = update(await read(user), text);
      await toolResult(await call(user, "save_entry", args));
      return async () => {
        const response = await call(user, "save_entry", args);
        assert.equal(response.status, 200);
        const { result } = await response.json();
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent.status, 409);
      };
    },
    readInChat: async (user) =>
      (await read(user)).entries.map((entry) => entry.title),
    readOnWeb,
    recordTexts: (snapshot) => snapshot.entries.map((entry) => entry.title),
    editOnWeb: (user, snapshot, text) =>
      request(user, api, "PUT", update(snapshot, text)),
  });
});

test("a moved entry survives a delayed retry and leaves its old date", async (t) => {
  const { request, call, close } = fixture();
  t.after(close);
  const read = async (day: string) =>
    toolResult<JournalSnapshot>(
      await call("alice", "get_journal", { from: day, to: day }),
    );
  const nextDate = "2026-01-19";
  const original = update(await read(date), "A movable entry");
  await toolResult(await call("alice", "save_entry", original));

  const snapshot: JournalSnapshot = await (await request("alice", query)).json();
  const moved = { ...snapshot.entries[0]!, date: nextDate };
  const correction = await request("alice", api, "PUT", {
    journalId: snapshot.journalId,
    revision: snapshot.revision,
    entry: moved,
  });
  assert.ok(correction.ok);
  assert.deepEqual((await read(date)).entries, []);

  const retry = await (await call("alice", "save_entry", original)).json();
  assert.equal(retry.result.structuredContent.status, 409);
  assert.deepEqual((await read(date)).entries, []);
  assert.deepEqual((await read(nextDate)).entries, [moved]);
});

test("guest and returning visitors reach the correct page", async (t) => {
  const { request, close } = fixture();
  t.after(close);
  for (const path of ["/journal", "/journal/", "/journal.html"]) {
    const guest = await request(null, path);
    assert.equal(guest.status, 302);
    assert.equal(
      guest.headers.get("Location"),
      "/signin-with-chatgpt?return_to=%2Fjournal",
    );
  }
  const home = await request("alice", "/");
  assert.equal(home.status, 302);
  assert.equal(home.headers.get("Location"), "/journal");
  assert.equal((await request("alice", "/journal")).status, 200);
});

test("writes require the original account and revision", async (t) => {
  const { request, call, close } = fixture();
  t.after(close);
  const snapshot: JournalSnapshot = await (
    await request("alice", query)
  ).json();
  const edit = update(snapshot, "A shared reading");
  const switched = await request("bob", api, "PUT", edit);
  assert.equal(switched.status, 409);
  const tool = await (await call("bob", "save_entry", edit)).json();
  assert.equal(tool.result.isError, true);
  assert.equal(tool.result.structuredContent.status, 409);
  assert.equal(
    (await request("alice", api, "PUT", edit, "https://other.invalid")).status,
    403,
  );
  const competing = await Promise.all(
    ["First edit", "Concurrent edit"].map((title) =>
      request("alice", api, "PUT", update(snapshot, title)),
    ),
  );
  assert.deepEqual(
    competing.map((response) => response.status).sort(),
    [200, 409],
  );
});

test("MCP accepts server clients without Origin and rejects cross-origin calls", async (t) => {
  const { request, close } = fixture();
  t.after(close);
  const packet = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "get_journal", arguments: range },
  };
  const foreign = await request(
    "alice",
    "/mcp",
    "POST",
    packet,
    "https://other.invalid",
  );
  assert.equal(foreign.status, 403);
  const direct = await request("alice", "/mcp", "POST", packet, null);
  assert.equal((await toolResult<JournalSnapshot>(direct)).journalId, "alice");
});

test("invalid dates, unbounded requests and malformed records are rejected", async (t) => {
  const { request, close } = fixture();
  t.after(close);
  for (const suffix of [
    "",
    "?from=2026-02-30&to=2026-03-01",
    "?from=0999-12-31&to=1000-01-01",
    "?from=9999-12-31&to=10000-01-01",
    "?from=2020-01-01&to=2022-01-01",
  ]) {
    assert.equal((await request("alice", api + suffix)).status, 400);
  }
  const snapshot: JournalSnapshot = await (
    await request("alice", query)
  ).json();
  for (const edge of ["1000-01-01", "9999-12-31"]) {
    assert.equal(
      (
        await request(
          "alice",
          api + "?" + new URLSearchParams({ from: edge, to: edge }),
        )
      ).status,
      200,
    );
  }
  const edit = update(snapshot, " ");
  assert.equal((await request("alice", api, "PUT", edit)).status, 400);
  assert.equal(
    (await request("alice", api, "PUT", { data: "a".repeat(33000) })).status,
    413,
  );
  assert.equal(
    (await request("alice", query)).headers.get("Cache-Control"),
    "private, no-store",
  );
});
