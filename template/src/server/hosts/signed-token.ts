import { isObject } from "../../domain/entry.ts";
import type { Host, HostFactory } from "../host.ts";

export interface SignedTokenOptions {
  /** The issuer a token must name. Agents are sent there to sign in. */
  issuer: string;
  /** The audience a token must name: this journal. */
  audience: string;
  /** Where the issuer publishes its signing keys as a JWKS document. */
  keys: string;
  /** Where a browser signs in and out. {return_to} becomes the path to come back to and {return_url} the full address. */
  signIn: string;
  signOut: string;
  /** A header a gateway forwards the token in. Authorization: Bearer always works. */
  header?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

const algorithms = {
  RS256: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
  ES256: { name: "ECDSA", hash: "SHA-256", namedCurve: "P-256" },
};
const metadataPath = "/.well-known/oauth-protected-resource";
const keyLifetime = 10 * 60_000;
const keyRetry = 60_000;

function bytes(part: string): Uint8Array<ArrayBuffer> {
  const binary = atob(part.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function section(part: string): unknown {
  return JSON.parse(new TextDecoder().decode(bytes(part)));
}

function address(template: string, returnTo: URL): string {
  return template
    .replaceAll(
      "{return_to}",
      encodeURIComponent(returnTo.pathname + returnTo.search),
    )
    .replaceAll("{return_url}", encodeURIComponent(returnTo.href));
}

/** Verifies tokens from one issuer. Tests supply their own fetch and clock. */
export function signedTokenHost(options: SignedTokenOptions): Host {
  const fetchKeys = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  let cached: { keys: Record<string, unknown>[]; at: number } | undefined;
  let asked = -Infinity;

  async function signingKeys(kid: unknown): Promise<Record<string, unknown>[]> {
    const stale = !cached || now() - cached.at > keyLifetime;
    // An unknown key ID may mean the issuer rotated its keys.
    const unknown = !cached?.keys.some((key) => key.kid === kid);
    // Ask again for either reason, but not on every request.
    if (!cached || ((stale || unknown) && now() - asked > keyRetry)) {
      asked = now();
      try {
        const response = await fetchKeys(options.keys, {
          headers: { Accept: "application/json" },
        });
        const document: unknown = response.ok ? await response.json() : null;
        if (!isObject(document) || !Array.isArray(document.keys))
          throw new Error("The issuer's signing keys are unavailable.");
        cached = { keys: document.keys.filter(isObject), at: asked };
      } catch (error) {
        // Keys already held outlast an outage at the issuer.
        if (!cached) throw error;
      }
    }
    return cached!.keys;
  }

  async function subject(token: string): Promise<string | null> {
    const [head, body, signature, ...rest] = token.split(".");
    if (!head || !body || !signature || rest.length) return null;
    let header: unknown;
    let claims: unknown;
    let signed: Uint8Array<ArrayBuffer>;
    try {
      header = section(head);
      claims = section(body);
      signed = bytes(signature);
    } catch {
      return null;
    }
    if (!isObject(header) || !isObject(claims)) return null;
    const { alg, kid } = header;
    // Only asymmetric signatures. A token cannot choose a weaker check.
    if (alg !== "RS256" && alg !== "ES256") return null;
    const algorithm = algorithms[alg];
    const jwk = (await signingKeys(kid)).find((key) => key.kid === kid);
    if (!jwk) return null;
    try {
      // Importing fails for a key of another type, use or algorithm.
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk as JsonWebKey,
        algorithm,
        false,
        ["verify"],
      );
      const content = new TextEncoder().encode(head + "." + body);
      if (!(await crypto.subtle.verify(algorithm, key, signed, content)))
        return null;
    } catch {
      return null;
    }
    const seconds = now() / 1000;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      claims.iss !== options.issuer ||
      !audiences.includes(options.audience) ||
      typeof claims.exp !== "number" ||
      claims.exp <= seconds ||
      (claims.nbf !== undefined &&
        !(typeof claims.nbf === "number" && claims.nbf <= seconds + 60)) ||
      typeof claims.sub !== "string" ||
      !claims.sub
    ) {
      return null;
    }
    return claims.sub;
  }

  function presented(request: Request): string | null {
    const forwarded = options.header
      ? request.headers.get(options.header)?.trim()
      : "";
    if (forwarded) return forwarded;
    const authorization = request.headers.get("Authorization")?.trim() ?? "";
    return /^Bearer +(\S+)$/i.exec(authorization)?.[1] ?? null;
  }

  return {
    async account(request) {
      const token = presented(request);
      return token ? subject(token) : null;
    },
    signIn: (returnTo) => address(options.signIn, returnTo),
    signOut: (returnTo) => address(options.signOut, returnTo),
    challenge: (request) =>
      `Bearer resource_metadata="${new URL(metadataPath + "/mcp", request.url).href}"`,
    respond(request) {
      const url = new URL(request.url);
      if (
        url.pathname !== metadataPath &&
        url.pathname !== metadataPath + "/mcp"
      )
        return;
      if (request.method !== "GET" && request.method !== "HEAD")
        return new Response(null, {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      // Agents read this to learn where to sign in before calling a tool.
      return Response.json(
        {
          resource: url.origin + "/mcp",
          authorization_servers: [options.issuer],
          bearer_methods_supported: ["header"],
        },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=3600",
          },
        },
      );
    },
  };
}

const configured = new Map<string, Host>();

/**
 * Any gateway or identity provider that vouches with a signed token (a JWT).
 * The journal checks the signature and never issues or stores a token.
 */
export const signedToken: HostFactory = (env) => {
  const {
    IDENTITY_ISSUER: issuer,
    IDENTITY_AUDIENCE: audience,
    IDENTITY_KEYS: keys,
    IDENTITY_SIGN_IN: signIn,
    IDENTITY_SIGN_OUT: signOut,
    IDENTITY_HEADER: header,
  } = env;
  if (!issuer || !audience || !keys || !signIn || !signOut) {
    throw new Error(
      "Set IDENTITY_ISSUER, IDENTITY_AUDIENCE, IDENTITY_KEYS, IDENTITY_SIGN_IN and IDENTITY_SIGN_OUT.",
    );
  }
  // One host per configuration keeps its signing keys cached between requests.
  const settings = JSON.stringify([
    issuer,
    audience,
    keys,
    signIn,
    signOut,
    header,
  ]);
  let host = configured.get(settings);
  if (!host) {
    host = signedTokenHost({ issuer, audience, keys, signIn, signOut, header });
    configured.set(settings, host);
  }
  return host;
};
