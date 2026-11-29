import { isUtf8 } from "node:buffer";
import { lstat, mkdir, open, readFile, readdir, realpath, rmdir, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const factory = fileURLToPath(new URL("../", import.meta.url));
const usage = "Usage: node scripts/create-skin.ts <slug> [destination]";
const ignored = new Set([".git", ".local", ".openai", ".wrangler", "node_modules", "dist", "coverage"]);
const excluded = (name: string): boolean =>
  ignored.has(name) || name === ".env" || (name.startsWith(".env.") && name !== ".env.example") ||
  /\.(?:sqlite|sqlite3|db)(?:-(?:shm|wal|journal))?$/.test(name);

export async function createSkin(slug: string, destination = slug): Promise<string> {
  if (slug.length > 63 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Use a slug of up to 63 lowercase letters, digits and single hyphens, starting with a letter.");
  }

  const template = await realpath(join(factory, "template"));
  const target = resolve(destination);
  const parent = await realpath(dirname(target));
  const resolvedTarget = join(parent, basename(target));
  if (resolvedTarget === template || resolvedTarget.startsWith(template + sep)) {
    throw new Error("Choose a destination outside the starter template.");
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
    const contractDirectory = join(resolvedTarget, "test", "contract");
    // The starter already has a test directory containing its domain adapter.
    await mkdir(contractDirectory);
    createdDirectories.push(contractDirectory);
    await write(join(contractDirectory, "verify.ts"), await readFile(join(factory, "contract", "verify.ts")));
    const { version } = JSON.parse(await readFile(join(factory, "package.json"), "utf8")) as { version: string };
    await write(join(resolvedTarget, ".agentic-skins.json"), JSON.stringify({ generator: "agentic-skins", version }, null, 2) + "\n");
    return resolvedTarget;
  } catch (error) {
    // Leave unrelated files alone if another process wrote into the new directory.
    for (const path of createdFiles.reverse()) await unlink(path).catch(() => {});
    for (const path of createdDirectories.reverse()) await rmdir(path).catch(() => {});
    throw error;
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const [slug, destination] = args;
  if (args.length === 1 && (slug === "--help" || slug === "-h")) {
    console.log(usage);
  } else if (!slug || args.length > 2 || args.some(arg => !arg || arg.startsWith("-"))) {
    console.error(usage);
    process.exitCode = 1;
  } else {
    try {
      const path = await createSkin(slug, destination);
      console.log(`Created ${path}\nRun npm ci and npm run check in the new project.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
