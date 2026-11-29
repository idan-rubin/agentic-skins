import assert from "node:assert/strict";
import { test } from "node:test";
import type { JournalSnapshot } from "../src/domain/entry.ts";
import { verifySkin, type TestUser } from "./contract/verify.ts";
import { api, date, fixture, query, range, testHosts } from "./fixture.ts";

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

for (const testHost of testHosts) {
  const on = " on " + testHost.name;

  test(
    "the website and chat implement the shared skin contract" + on,
    async (t) => {
      const { request, rpc, call, close } = fixture(testHost);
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
          await toolResult(
            await call(user, "save_entry", update(await read(user), text)),
          );
        },
        readInChat: async (user) =>
          (await read(user)).entries.map((entry) => entry.title),
        readOnWeb,
        recordTexts: (snapshot) => snapshot.entries.map((entry) => entry.title),
        editOnWeb: (user, snapshot, text) =>
          request(user, api, "PUT", update(snapshot, text)),
      });
    },
  );

  test(
    "guest and returning visitors reach the correct page" + on,
    async (t) => {
      const { request, close } = fixture(testHost);
      t.after(close);
      for (const path of ["/journal", "/journal/", "/journal.html"]) {
        const guest = await request(null, path);
        assert.equal(guest.status, 302);
        assert.equal(guest.headers.get("Location"), testHost.signIn);
      }
      const home = await request("alice", "/");
      assert.equal(home.status, 302);
      assert.equal(home.headers.get("Location"), "/journal");
      assert.equal((await request("alice", "/journal")).status, 200);
    },
  );

  test("writes require the original account and revision" + on, async (t) => {
    const { request, call, close } = fixture(testHost);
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
      (await request("alice", api, "PUT", edit, "https://other.invalid"))
        .status,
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

  test(
    "MCP accepts server clients without Origin and rejects cross-origin calls" +
      on,
    async (t) => {
      const { request, close } = fixture(testHost);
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
      assert.equal(
        (await toolResult<JournalSnapshot>(direct)).journalId,
        "alice",
      );
    },
  );

  test(
    "invalid dates, unbounded requests and malformed records are rejected" + on,
    async (t) => {
      const { request, close } = fixture(testHost);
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
        (await request("alice", api, "PUT", { data: "a".repeat(33000) }))
          .status,
        413,
      );
      assert.equal(
        (await request("alice", query)).headers.get("Cache-Control"),
        "private, no-store",
      );
    },
  );
}
