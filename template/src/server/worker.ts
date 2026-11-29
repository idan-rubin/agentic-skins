import {
  chosenHost,
  type Host,
  type HostEnv,
  type HostFactory,
} from "./host.ts";
import { JournalError, json, privateHeaders, readJson } from "./http.ts";
import { Journal, type JournalDB } from "./journal.ts";
import { handleMcp } from "./mcp.ts";

export type SiteAssets = Record<
  string,
  readonly [contentType: string, body: string]
>;
type Env = HostEnv & { DB?: JournalDB };

function redirect(location: string) {
  return new Response(null, {
    status: 302,
    headers: { ...privateHeaders, Location: location },
  });
}

function methodNotAllowed(allow: string) {
  return new Response(null, {
    status: 405,
    headers: { ...privateHeaders, Allow: allow },
  });
}

/** Sign-in and sign-out only ever return to a page on this site. */
function returnTo(url: URL, fallback: string): URL {
  const safe = new URL(fallback, url.origin);
  const requested = url.searchParams.get("return_to") ?? "";
  if (!requested.startsWith("/")) return safe;
  try {
    const target = new URL(requested, url.origin);
    return target.origin === url.origin ? target : safe;
  } catch {
    return safe;
  }
}

async function journalApi(
  request: Request,
  url: URL,
  getJournal: () => Journal,
): Promise<Response> {
  try {
    const journal = getJournal();
    if (request.method === "GET") {
      return json(
        await journal.read({
          from: url.searchParams.get("from"),
          to: url.searchParams.get("to"),
        }),
      );
    }
    if (request.method !== "PUT") return methodNotAllowed("GET, PUT");
    if (request.headers.get("Origin") !== url.origin)
      throw new JournalError(403, "Cross-origin request denied.");
    return json(await journal.save(await readJson(request)));
  } catch (error) {
    if (error instanceof JournalError)
      return json({ error: error.message }, error.status);
    return json({ error: "Journal storage is unavailable." }, 503);
  }
}

function page(
  request: Request,
  url: URL,
  assets: SiteAssets,
  host: Host,
  owner: string | null,
): Response {
  if (request.method !== "GET" && request.method !== "HEAD")
    return methodNotAllowed("GET, HEAD");
  const path = url.pathname;
  if (path === "/signin") {
    const target = returnTo(url, "/journal");
    // A gateway may already have signed the visitor in on the way here.
    return redirect(
      owner ? target.pathname + target.search : host.signIn(target),
    );
  }
  if (path === "/signout") return redirect(host.signOut(returnTo(url, "/")));
  const home = path === "/" || path === "/home.html" || path === "/index.html";
  const privatePage =
    path === "/journal" || path === "/journal/" || path === "/journal.html";
  if (home && owner) return redirect("/journal" + url.search);
  if (privatePage && !owner)
    return redirect(host.signIn(new URL("/journal" + url.search, url.origin)));
  const key = home ? "/home.html" : privatePage ? "/journal.html" : path;
  if (!Object.hasOwn(assets, key))
    return new Response(null, { status: 404, headers: privateHeaders });
  const [contentType, content] = assets[key]!;
  return new Response(request.method === "HEAD" ? null : content, {
    headers: { ...privateHeaders, "Content-Type": contentType },
  });
}

export function createWorker(
  assets: SiteAssets,
  hostFactory: HostFactory = chosenHost,
) {
  return {
    async fetch(request: Request, env: Env = {}): Promise<Response> {
      const url = new URL(request.url);
      let host: Host;
      let owner: string | null;
      try {
        host = hostFactory(env);
        const answer = host.respond?.(request);
        if (answer) return answer;
        owner = await host.account(request);
      } catch (error) {
        console.error(error);
        return json({ error: "Sign-in is unavailable." }, 503);
      }
      function getJournal(): Journal {
        if (!owner)
          throw new JournalError(401, "Sign in to open your journal.");
        if (!env.DB)
          throw new JournalError(503, "Journal storage is unavailable.");
        return new Journal(env.DB, owner);
      }
      if (url.pathname === "/mcp")
        return handleMcp(request, getJournal, host.challenge?.(request));
      if (url.pathname === "/api/journal")
        return journalApi(request, url, getJournal);
      return page(request, url, assets, host, owner);
    },
  };
}
