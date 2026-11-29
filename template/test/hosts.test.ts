import assert from "node:assert/strict";
import { test } from "node:test";
import { signedToken } from "../src/server/hosts/signed-token.ts";
import { createWorker } from "../src/server/worker.ts";
import {
  createIssuer,
  fixture,
  noon,
  query,
  range,
  signedTokenTestHost,
  sitesTestHost,
  testHosts,
  tokenTestHost,
} from "./fixture.ts";

const getJournal = { name: "get_journal", arguments: range };

for (const testHost of testHosts) {
  test(`sign-in goes through ${testHost.name} and returns to this site`, async (t) => {
    const { request, close } = fixture(testHost);
    t.after(close);
    const location = async (path: string) =>
      (await request(null, path)).headers.get("Location");
    const month = "%2Fjournal%3Fmonth%3D2026-01";
    assert.equal(
      await location("/signin?return_to=" + month),
      testHost.signIn.replace("%2Fjournal", month),
    );
    for (const elsewhere of [
      "//elsewhere.example",
      "https://elsewhere.example/",
      "/\\elsewhere.example",
      "/\t/elsewhere.example",
      "journal",
    ]) {
      assert.equal(
        await location("/signin?return_to=" + encodeURIComponent(elsewhere)),
        testHost.signIn,
        elsewhere,
      );
    }
    assert.equal(await location("/signin"), testHost.signIn);
    assert.equal((await request(null, "/signin", "POST", {})).status, 405);
    const signedIn = await request("alice", "/signin?return_to=" + month);
    assert.equal(signedIn.headers.get("Location"), "/journal?month=2026-01");
  });
}

test("each host signs out in its own way", async (t) => {
  const expected = [
    "/signout-with-chatgpt?return_to=%2F",
    "https://issuer.example/signout?return_url=https%3A%2F%2Freading-test.example%2F",
  ];
  for (const [index, testHost] of testHosts.entries()) {
    const { request, close } = fixture(testHost);
    t.after(close);
    const response = await request("alice", "/signout?return_to=%2F");
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), expected[index]);
  }
});

test("a signed token must come from the configured issuer for this journal", async (t) => {
  const issuer = await createIssuer();
  let token = "";
  const { request, close } = fixture({
    ...tokenTestHost(issuer),
    async identify(headers) {
      headers.set("Authorization", "Bearer " + token);
    },
  });
  t.after(close);
  const status = async (presented: string) => {
    token = presented;
    return (await request("alice", query)).status;
  };
  // Issuers also publish keys that name no algorithm, and elliptic-curve keys.
  const unlabeled = await issuer.generate();
  const { alg: _, ...unlabeledKey } = await issuer.publish(unlabeled, "key-2");
  const curve = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const encryption = await issuer.generate();
  issuer.published.push(unlabeledKey, await issuer.publish(curve, "key-3"), {
    ...(await issuer.publish(encryption, "key-4")),
    use: "enc",
  });

  const valid = await issuer.token({ sub: "alice" });
  const accepted: Record<string, string> = {
    "a valid token": valid,
    "one of several audiences": await issuer.token({
      sub: "alice",
      aud: ["other", issuer.audience],
    }),
    "a key that names no algorithm": await issuer.token(
      { sub: "alice" },
      { alg: "RS256", kid: "key-2" },
      unlabeled.privateKey,
    ),
    "an elliptic-curve signature": await issuer.token(
      { sub: "alice" },
      { alg: "ES256", kid: "key-3" },
      curve.privateKey,
    ),
  };
  for (const [reason, presented] of Object.entries(accepted)) {
    assert.equal(await status(presented), 200, reason);
  }

  const [head, body, signature] = valid.split(".") as [string, string, string];
  const stranger = await issuer.generate();
  const other = await issuer.token({ sub: "bob" });
  const rejected: Record<string, string> = {
    expired: await issuer.token({ sub: "alice", exp: noon / 1000 }),
    "not valid yet": await issuer.token({
      sub: "alice",
      nbf: noon / 1000 + 600,
    }),
    "another issuer": await issuer.token({
      sub: "alice",
      iss: "https://other.example",
    }),
    "another audience": await issuer.token({
      sub: "alice",
      aud: "https://other.example/mcp",
    }),
    "no subject": await issuer.token({}),
    "a subject that is not text": await issuer.token({ sub: 123 }),
    "no expiry": await issuer.token({ sub: "alice", exp: undefined }),
    unsigned:
      (await issuer.token({ sub: "alice" }, { alg: "none" }))
        .split(".")
        .slice(0, 2)
        .join(".") + ".",
    "a symmetric algorithm": await issuer.token(
      { sub: "alice" },
      { alg: "HS256", kid: "key-1" },
    ),
    "an algorithm the host does not accept": await issuer.token(
      { sub: "alice" },
      { alg: "RS512", kid: "key-2" },
      unlabeled.privateKey,
    ),
    "a key of the wrong type": await issuer.token(
      { sub: "alice" },
      { alg: "RS256", kid: "key-3" },
    ),
    "a key published for encryption": await issuer.token(
      { sub: "alice" },
      { alg: "RS256", kid: "key-4" },
      encryption.privateKey,
    ),
    "claims swapped under another signature": [
      head,
      body,
      other.split(".")[2],
    ].join("."),
    "another key using the same ID": await issuer.token(
      { sub: "alice" },
      { alg: "RS256", kid: "key-1" },
      stranger.privateKey,
    ),
    "an unknown key": await issuer.token(
      { sub: "alice" },
      { alg: "RS256", kid: "key-9" },
    ),
    "extra parts": valid + "." + signature,
    "not a token": "not-a-token",
  };
  for (const [reason, presented] of Object.entries(rejected)) {
    assert.equal(await status(presented), 401, reason);
  }
});

test("a gateway can forward the token in its own header", async (t) => {
  const issuer = await createIssuer();
  const testHost = tokenTestHost(issuer, { header: "X-Verified-Token" });
  const { request, close } = fixture({
    ...testHost,
    async identify(headers, user) {
      headers.set("X-Verified-Token", await issuer.token({ sub: user }));
    },
  });
  t.after(close);
  assert.equal(
    (await (await request("alice", query)).json()).journalId,
    "alice",
  );
  const bearer = fixture(testHost);
  t.after(bearer.close);
  assert.equal((await bearer.request("bob", query)).status, 200);
});

test("signing keys are cached, refreshed after a rotation and kept through an outage", async (t) => {
  const issuer = await createIssuer();
  let clock = noon;
  let token = "";
  const fresh = () => ({ sub: "alice", exp: clock / 1000 + 300 });
  const testHost = {
    ...tokenTestHost(issuer, { now: () => clock }),
    async identify(headers: Headers) {
      headers.set("Authorization", "Bearer " + token);
    },
  };
  const { request, close } = fixture(testHost);
  t.after(close);
  const status = async (presented: string) => {
    token = presented;
    return (await request("alice", query)).status;
  };

  assert.equal(await status(await issuer.token(fresh())), 200);
  assert.equal(await status(await issuer.token(fresh())), 200);
  assert.equal(issuer.requests, 1);

  const rotated = await issuer.generate();
  issuer.published.push(await issuer.publish(rotated, "key-2"));
  const next = () =>
    issuer.token(fresh(), { alg: "RS256", kid: "key-2" }, rotated.privateKey);
  assert.equal(await status(await next()), 401);
  assert.equal(
    issuer.requests,
    1,
    "An unknown key ID is not looked up on every request",
  );
  clock += 61_000;
  assert.equal(await status(await next()), 200);
  assert.equal(issuer.requests, 2);

  issuer.reachable = false;
  clock += 11 * 60_000;
  assert.equal(
    await status(await next()),
    200,
    "Cached keys outlast an outage",
  );
  const asked = issuer.requests;
  const stranger = () => issuer.token(fresh(), { alg: "RS256", kid: "key-9" });
  assert.equal(await status(await stranger()), 401);
  assert.equal(await status(await stranger()), 401);
  assert.equal(
    issuer.requests,
    asked,
    "An outage does not turn every request into a key lookup",
  );

  t.mock.method(console, "error", () => {});
  const cold = fixture({
    ...testHost,
    host: tokenTestHost(issuer, { now: () => clock }).host,
  });
  t.after(cold.close);
  const unavailable = await cold.request("alice", query);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), {
    error: "Sign-in is unavailable.",
  });
});

test("an agent learns where to sign in from the host that takes tokens", async (t) => {
  const { origin } = signedTokenTestHost;
  const metadata = origin + "/.well-known/oauth-protected-resource";
  const { request, call, close } = fixture(signedTokenTestHost);
  t.after(close);
  const denied = await call(null, getJournal.name, getJournal.arguments);
  assert.equal(denied.status, 401);
  assert.equal(
    denied.headers.get("WWW-Authenticate"),
    `Bearer resource_metadata="${metadata}/mcp"`,
  );
  for (const path of [metadata, metadata + "/mcp"]) {
    const response = await request(null, new URL(path).pathname);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      resource: origin + "/mcp",
      authorization_servers: ["https://issuer.example"],
      bearer_methods_supported: ["header"],
    });
  }
  assert.equal(
    (await request(null, new URL(metadata).pathname, "POST", {})).status,
    405,
  );

  const sites = fixture(sitesTestHost);
  t.after(sites.close);
  const signedOut = await sites.call(
    null,
    getJournal.name,
    getJournal.arguments,
  );
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.headers.get("WWW-Authenticate"), null);
  assert.equal(
    (await sites.request(null, new URL(metadata).pathname)).status,
    404,
  );
});

test("a chat app can connect with either MCP handshake", async (t) => {
  const { rpc, close } = fixture(sitesTestHost);
  t.after(close);
  const result = async (method: string, params = {}) =>
    (await (await rpc(null, method, params)).json()).result;
  assert.deepEqual((await result("server/discover")).supportedVersions, [
    "2026-07-28",
  ]);
  const earlier = await result("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(earlier.protocolVersion, "2025-06-18");
  assert.match(earlier.instructions, /get_journal/);
  const unknown = await result("initialize", { protocolVersion: "1999-01-01" });
  assert.equal(unknown.protocolVersion, "2025-11-25");
});

test("the signed-token host refuses to run without its settings", async (t) => {
  assert.throws(() => signedToken({}), /IDENTITY_ISSUER/);
  const settings = {
    IDENTITY_ISSUER: "https://issuer.example",
    IDENTITY_AUDIENCE: "https://reading-test.example/mcp",
    IDENTITY_KEYS: "https://issuer.example/keys",
    IDENTITY_SIGN_IN: "https://issuer.example/signin",
    IDENTITY_SIGN_OUT: "https://issuer.example/signout",
  };
  assert.equal(signedToken(settings), signedToken({ ...settings }));
  assert.notEqual(
    signedToken(settings),
    signedToken({ ...settings, IDENTITY_HEADER: "X-Verified-Token" }),
  );

  t.mock.method(console, "error", () => {});
  const unconfigured = createWorker({}, signedToken);
  const response = await unconfigured.fetch(
    new Request(signedTokenTestHost.origin + "/"),
    {},
  );
  assert.equal(response.status, 503);
});
