import { readdirSync } from "node:fs";
import { join } from "node:path";

// Hosts receive generated pages and scripts. The project only authors TypeScript and CSS.
const output = new Set([".git", ".local", ".upstream", ".wrangler", "coverage", "dist", "node_modules"]);
const disallowed = /\.(?:x?html?|[cm]?jsx?|tsx|s[ac]ss|less|vue|svelte)$/i;

function check(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!output.has(entry.name)) check(path);
    } else if (disallowed.test(entry.name)) {
      throw new Error("Use TypeScript for page structure and behavior and plain CSS for styles. Found " + path);
    }
  }
}

check(".");
