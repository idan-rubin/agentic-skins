import { readFileSync } from "node:fs";
import { openDatabase } from "../scripts/sqlite.ts";
import type { Host } from "../src/server/host.ts";
import {
  signedTokenHost,
  type SignedTokenOptions,
} from "../src/server/hosts/signed-token.ts";
import { sites } from "../src/server/hosts/sites.ts";
import { createWorker } from "../src/server/worker.ts";
import type { TestUser } from "./contract/verify.ts";

export const date = "2026-01-18";
export const range = { from: date, to: date };
export const api = "/api/journal";
export const query = api + "?" + new URLSearchParams(range);
export const noon = Date.parse(date + "T12:00:00Z");

const page = (name: string) =>
  readFileSync(new URL("../public/" + name, import.meta.url), "utf8");
const pages = {
  "/home.html": ["text/html", page("home.html")],
  "/journal.html": ["text/html", page("journal.html")],
} as const;

const encode = (value: object | ArrayBuffer) =>
  (value instanceof ArrayBuffer
    ? Buffer.from(value)
    : Buffer.from(JSON.stringify(value))
  ).toString("base64url");

/** A fictional identity provider that signs tokens and publishes its keys. */
export async function createIssuer(url = "https://issuer.example") {
  const signing = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const generate = () =>
    crypto.subtle.generateKey(
      {
        ...signing,
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
      },
      true,
      ["sign", "verify"],
    );
  const publish = async (pair: CryptoKeyPair, kid: string) => ({
    ...(await crypto.subtle.exportKey("jwk", pair.publicKey)),
    kid,
    use: "sig",
  });
  const pair = await generate();
  const issuer = {
    url,
    audience: "https://reading-test.example/mcp",
    keys: url + "/keys",
    published: [await publish(pair, "key-1")] as object[],
    reachable: true,
    requests: 0,
    generate,
    publish,
    fetch: (async (input) => {
      issuer.requests++;
      if (String(input) !== issuer.keys || !issuer.reachable)
        return new Response(null, { status: 503 });
      return Response.json({ keys: issuer.published });
    }) as typeof fetch,
    /** A valid five-minute token for this journal unless a claim or key says otherwise. */
    async token(
      claims: object,
      header: object = { alg: "RS256", kid: "key-1" },
      key: CryptoKey = pair.privateKey,
    ): Promise<string> {
      const content =
        encode(header) +
        "." +
        encode({
          iss: url,
          aud: issuer.audience,
          exp: noon / 1000 + 300,
          ...claims,
        });
      const signature = await crypto.subtle.sign(
        key.algorithm.name === "ECDSA"
          ? { ...key.algorithm, hash: "SHA-256" }
          : signing,
        key,
        Buffer.from(content),
      );
      return content + "." + encode(signature);
    },
    options(overrides: Partial<SignedTokenOptions> = {}): SignedTokenOptions {
      return {
        issuer: url,
        audience: issuer.audience,
        keys: issuer.keys,
        signIn: url + "/signin?return_to={return_to}",
        signOut: url + "/signout?return_url={return_url}",
        fetch: issuer.fetch,
        now: () => noon,
        ...overrides,
      };
    },
  };
  return issuer;
}

export interface TestHost {
  name: string;
  origin: string;
  host: Host;
  /** Marks a request as this user's, the way the real host would. */
  identify(headers: Headers, user: TestUser): Promise<void>;
  /** Where the host sends a guest who opens the journal. */
  signIn: string;
}

export type Issuer = Awaited<ReturnType<typeof createIssuer>>;

export const sitesTestHost: TestHost = {
  name: "ChatGPT Sites",
  origin: "https://reading-test.example.chatgpt.site",
  host: sites({}),
  async identify(headers, user) {
    headers.set("oai-authenticated-user-id", user);
    headers.set("oai-authenticated-user-email", user + "@example.invalid");
  },
  signIn: "/signin-with-chatgpt?return_to=%2Fjournal",
};

export function tokenTestHost(
  issuer: Issuer,
  overrides: Partial<SignedTokenOptions> = {},
): TestHost {
  return {
    name: "a signed token",
    origin: "https://reading-test.example",
    host: signedTokenHost(issuer.options(overrides)),
    async identify(headers, user) {
      const token = await issuer.token({ sub: user });
      headers.set("Authorization", "Bearer " + token);
    },
    signIn: issuer.url + "/signin?return_to=%2Fjournal",
  };
}

export const signedTokenTestHost = tokenTestHost(await createIssuer());

/** Every test of shared behavior runs once per host. */
export const testHosts = [sitesTestHost, signedTokenTestHost];

export function fixture({ origin, host, identify }: TestHost) {
  const DB = openDatabase();
  const worker = createWorker(pages, () => host);
  async function request(
    user: TestUser | null,
    path: string,
    method = "GET",
    body?: object,
    requestOrigin: string | null = origin,
  ) {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (requestOrigin !== null) headers.set("Origin", requestOrigin);
    if (user) await identify(headers, user);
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
