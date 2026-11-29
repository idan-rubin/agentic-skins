import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { providers } from "./create-skin.ts";

const create = fileURLToPath(new URL("./create-skin.ts", import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run this check with npm run check.");
const scratch = await mkdtemp(join(tmpdir(), "agentic-skins-check-"));

try {
  // Every provider gets its own freshly generated project and the full check.
  for (const provider of Object.keys(providers)) {
    const output = join(scratch, provider, "reading-journal");
    await mkdir(join(scratch, provider));
    execFileSync(process.execPath, [create, "reading-journal", output, "--provider", provider], { stdio: "inherit" });
    for (const args of [["ci", "--no-audit", "--no-fund"], ["run", "check"]]) {
      execFileSync(process.execPath, [npm, ...args], { cwd: output, stdio: "inherit" });
    }
  }
} finally {
  await rm(scratch, { recursive: true, force: true });
}
