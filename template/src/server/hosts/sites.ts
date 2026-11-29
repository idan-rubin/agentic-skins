import type { Host, HostFactory } from "../host.ts";

function gateway(path: string, returnTo: URL): string {
  return (
    path +
    "?return_to=" +
    encodeURIComponent(returnTo.pathname + returnTo.search)
  );
}

const host: Host = {
  async account(request) {
    const url = new URL(request.url);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".chatgpt.site"))
      return null;
    const id = request.headers.get("oai-authenticated-user-id")?.trim();
    const email = request.headers.get("oai-authenticated-user-email")?.trim();
    return id && email ? id : null;
  },
  signIn: (returnTo) => gateway("/signin-with-chatgpt", returnTo),
  signOut: (returnTo) => gateway("/signout-with-chatgpt", returnTo),
};

/** ChatGPT Sites. Deploy only behind Sites Dispatch, which strips caller headers and injects verified identity. */
export const sites: HostFactory = () => host;
