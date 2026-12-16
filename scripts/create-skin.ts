import { isUtf8 } from "node:buffer";
import { lstat, mkdir, open, readFile, readdir, realpath, rmdir, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const factory = fileURLToPath(new URL("../", import.meta.url));
const starters = join(factory, "starters");
const ignored = new Set([".git", ".local", ".openai", ".wrangler", "node_modules", "dist", "coverage"]);
const excluded = (name: string): boolean =>
  ignored.has(name) || name === ".env" || (name.startsWith(".env.") && name !== ".env.example") ||
  /\.(?:sqlite|sqlite3|db)(?:-(?:shm|wal|journal))?$/.test(name);

export async function providers(): Promise<string[]> {
  const entries = await readdir(starters, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
}

export async function createSkin(slug: string, provider: string, destination = slug): Promise<string> {
  if (slug.length > 63 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Use a slug of up to 63 lowercase letters, digits and single hyphens, starting with a letter.");
  }
  if (provider === "claude" && /claude|anthropic/.test(slug)) {
    throw new Error('Claude skill names cannot contain "claude" or "anthropic". Choose a different slug.');
  }
  const available = await providers();
  if (!available.includes(provider)) throw new Error(`Choose a provider: ${available.join(", ")}.`);

  const template = await realpath(join(starters, provider));
  const target = resolve(destination);
  const parent = await realpath(dirname(target));
  const resolvedTarget = join(parent, basename(target));
  const startersRoot = dirname(template);
  if (resolvedTarget === startersRoot || resolvedTarget.startsWith(startersRoot + sep)) {
    throw new Error("Choose a destination outside the starters.");
  }
  // mkdir exclusively claims the destination, including when generators run concurrently.
  try {
    await mkdir(resolvedTarget);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Destination already exists: ${resolvedTarget}`);
    }
    throw error;
  }

  const createdDirectories = [resolvedTarget];
  const createdFiles: string[] = [];
  const displayName = slug.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  const render = (value: string): string =>
    value.replaceAll("__SKIN_SLUG__", slug).replaceAll("__SKIN_NAME__", displayName);

  async function write(path: string, data: string | Buffer, mode?: number): Promise<void> {
    const file = await open(path, "wx", mode);
    createdFiles.push(path);
    try {
      await file.writeFile(data);
    } finally {
      await file.close();
    }
  }

  async function copyTemplate(source: string, output: string): Promise<void> {
    for (const entry of await readdir(source, { withFileTypes: true })) {
      if (excluded(entry.name)) continue;
      const from = join(source, entry.name);
      const to = join(output, render(entry.name));
      if (entry.isDirectory()) {
        await mkdir(to);
        createdDirectories.push(to);
        await copyTemplate(from, to);
      } else if (entry.isFile()) {
        const bytes = await readFile(from);
        const content = isUtf8(bytes) && !bytes.includes(0) ? render(bytes.toString("utf8")) : bytes;
        await write(to, content, (await lstat(from)).mode & 0o777);
      } else {
        throw new Error(`Unsupported template entry: ${from}`);
      }
    }
  }

  try {
    await copyTemplate(template, resolvedTarget);
    // Share the build-time renderer and source check while keeping each output standalone.
    if (provider === "chatgpt" || provider === "claude") {
      await write(join(resolvedTarget, "src/web/element.ts"), await readFile(join(factory, "scripts/element.ts")));
      await write(join(resolvedTarget, "scripts/check-source.ts"), await readFile(join(factory, "scripts/check-source.ts")));
    }
    // A starter whose test adapts the shared contract gets its own copy of the scenario.
    if (await lstat(join(template, "test", "contract.test.ts")).then(() => true, () => false)) {
      const contractDirectory = join(resolvedTarget, "test", "contract");
      await mkdir(contractDirectory);
      createdDirectories.push(contractDirectory);
      await write(join(contractDirectory, "verify.ts"), await readFile(join(factory, "contract", "verify.ts")));
    }
    const { version } = JSON.parse(await readFile(join(factory, "package.json"), "utf8")) as { version: string };
    await write(join(resolvedTarget, ".agentic-skins.json"), JSON.stringify({ generator: "agentic-skins", version, provider }, null, 2) + "\n");
    return resolvedTarget;
  } catch (error) {
    // Leave unrelated files alone if another process wrote into the new directory.
    for (const path of createdFiles.reverse()) await unlink(path).catch(() => {});
    for (const path of createdDirectories.reverse()) await rmdir(path).catch(() => {});
    throw error;
  }
}

function readArguments(args: string[]) {
  try {
    const { values, positionals } = parseArgs({
      args,
      options: { provider: { type: "string" }, help: { type: "boolean", short: "h" } },
      allowPositionals: true,
    });
    return { ...values, positionals };
  } catch {
    return undefined;
  }
}

if (import.meta.main) {
  const usage = `Usage: node scripts/create-skin.ts <slug> [destination] --provider <${(await providers()).join("|")}>`;
  const args = readArguments(process.argv.slice(2));
  const [slug, destination] = args?.positionals ?? [];
  if (args?.help) {
    console.log(usage);
  } else if (!args || !slug || !args.provider || args.positionals.length > 2) {
    console.error(usage);
    process.exitCode = 1;
  } else {
    try {
      const path = await createSkin(slug, args.provider, destination);
      console.log(`Created ${path}\nRun npm ci and npm run check in the new project.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
