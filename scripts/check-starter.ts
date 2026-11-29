import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const create = fileURLToPath(new URL("./create-skin.ts", import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run this check with npm run check.");
const scratch = await mkdtemp(join(tmpdir(), "agentic-skins-check-"));
const output = join(scratch, "reading-journal");

try {
  execFileSync(process.execPath, [create, "reading-journal", output], { stdio: "inherit" });
  for (const args of [["ci", "--no-audit", "--no-fund"], ["run", "check"]]) {
    execFileSync(process.execPath, [npm, ...args], { cwd: output, stdio: "inherit" });
  }
} finally {
  await rm(scratch, { recursive: true, force: true });
}
