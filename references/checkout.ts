import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { references } from "./pins.ts";

const cache = fileURLToPath(new URL("./.upstream/", import.meta.url));
mkdirSync(cache, { recursive: true });

function git(directory: string, ...args: string[]): string {
  return execFileSync("git", ["-C", directory, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

for (const [name, revision] of Object.entries(references)) {
  const source = `https://github.com/idan-rubin/${name}.git`;
  const destination = join(cache, name);
  if (existsSync(destination)) {
    if (git(destination, "status", "--porcelain", "--untracked-files=all")) {
      throw new Error(`Reference checkout has local changes: ${destination}`);
    }
    if (git(destination, "rev-parse", "HEAD") !== revision) {
      git(destination, "fetch", "--quiet", "--depth=1", source, revision);
      git(destination, "checkout", "--quiet", "--detach", revision);
    }
  } else {
    const staging = mkdtempSync(join(cache, `.${name}-`));
    try {
      git(staging, "init", "--quiet");
      git(staging, "fetch", "--quiet", "--depth=1", source, revision);
      git(staging, "checkout", "--quiet", "--detach", revision);
      renameSync(staging, destination);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  if (git(destination, "rev-parse", "HEAD") !== revision) throw new Error(`Unexpected ${name} revision`);
  console.log(`${name} ${revision}`);
}
