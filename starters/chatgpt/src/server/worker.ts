import { JournalError, json, privateHeaders, readJson } from "./http.ts";
import { Journal, type JournalDB } from "./journal.ts";
import { handleMcp } from "./mcp.ts";

export type SiteAssets = Record<
  string,
  readonly [contentType: string, body: string]
>;
type Identity = (request: Request) => string | null;

/** Deploy only behind Sites Dispatch, which strips caller headers and injects verified identity. */
function sitesIdentity(request: Request): string | null {
  const url = new URL(request.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".chatgpt.site"))
    return null;
  const id = request.headers.get("oai-authenticated-user-id")?.trim();
  const email = request.headers.get("oai-authenticated-user-email")?.trim();
  return id && email ? id : null;
}

function redirect(path: string) {
  return new Response(null, {
    status: 302,
    headers: { ...privateHeaders, Location: path },
  });
}

export function createWorker(
  assets: SiteAssets,
  identity: Identity = sitesIdentity,
) {
  return {
    async fetch(
      request: Request,
      env: { DB?: JournalDB } = {},
    ): Promise<Response> {
      const url = new URL(request.url);
      const path = url.pathname;
      const owner = identity(request);
      function getJournal(): Journal {
        if (!owner)
          throw new JournalError(401, "Sign in to open your journal.");
        if (!env.DB)
          throw new JournalError(503, "Journal storage is unavailable.");
        return new Journal(env.DB, owner);
      }
      if (path === "/mcp") return handleMcp(request, getJournal);
      if (path === "/api/journal") {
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
          if (request.method !== "PUT")
            return new Response(null, {
              status: 405,
              headers: { ...privateHeaders, Allow: "GET, PUT" },
            });
          if (request.headers.get("Origin") !== url.origin)
            throw new JournalError(403, "Cross-origin request denied.");
          return json(await journal.save(await readJson(request)));
        } catch (error) {
          if (error instanceof JournalError)
            return json({ error: error.message }, error.status);
          return json({ error: "Journal storage is unavailable." }, 503);
        }
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response(null, {
          status: 405,
          headers: { ...privateHeaders, Allow: "GET, HEAD" },
        });
      }
      const home =
        path === "/" || path === "/home.html" || path === "/index.html";
      const privatePage =
        path === "/journal" || path === "/journal/" || path === "/journal.html";
      if (home && owner) return redirect("/journal" + url.search);
      if (privatePage && !owner)
        return redirect(
          "/signin-with-chatgpt?return_to=" +
            encodeURIComponent("/journal" + url.search),
        );
      const key = home ? "/home.html" : privatePage ? "/journal.html" : path;
      if (!Object.hasOwn(assets, key))
        return new Response(null, { status: 404, headers: privateHeaders });
      const [contentType, content] = assets[key]!;
      return new Response(request.method === "HEAD" ? null : content, {
        headers: { ...privateHeaders, "Content-Type": contentType },
      });
    },
  };
}
