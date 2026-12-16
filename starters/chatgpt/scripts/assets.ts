import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { SiteAssets } from "../src/server/worker.ts";
import { pages } from "../src/web/page.ts";

export async function collectAssets(): Promise<SiteAssets> {
  const [styles, client] = await Promise.all([
    readFile(new URL("../public/styles.css", import.meta.url), "utf8"),
    build({
      entryPoints: [fileURLToPath(new URL("../src/web/journal.ts", import.meta.url))],
      bundle: true, write: false, platform: "browser", format: "esm", target: "es2022",
    }),
  ]);
  return {
    ...pages,
    "/styles.css": ["text/css; charset=utf-8", styles],
    "/journal.js": ["text/javascript; charset=utf-8", client.outputFiles[0]!.text],
  };
}
