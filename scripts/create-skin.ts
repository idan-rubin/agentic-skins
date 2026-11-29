import { isUtf8 } from "node:buffer";
import { lstat, mkdir, open, readFile, readdir, realpath, rmdir, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/**
 * The chat apps a skin can be created for. Each one names itself in the skin's
 * pages and documents and picks the host that signs its people in.
 */
export const providers = {
  chatgpt: { name: "ChatGPT", host: "sites", signIn: "Sign in with ChatGPT" },
  claude: { name: "Claude", host: "signedToken", signIn: "Sign in" },
} as const;
type ProviderId = keyof typeof providers;

const providerIds = Object.keys(providers);
const factory = fileURLToPath(new URL("../", import.meta.url));
const usage = `Usage: node scripts/create-skin.ts <slug> [destination] --provider <${providerIds.join("|")}>`;
const ignored = new Set([".git", ".local", ".openai", ".wrangler", "node_modules", "dist", "coverage"]);
const excluded = (name: string): boolean =>
  ignored.has(name) || name === ".env" || (name.startsWith(".env.") && name !== ".env.example") ||
  /\.(?:sqlite|sqlite3|db)(?:-(?:shm|wal|journal))?$/.test(name);

function isProvider(value: string): value is ProviderId {
  return Object.hasOwn(providers, value);
}

export async function createSkin(slug: string, provider: string, destination = slug): Promise<string> {
  if (slug.length > 63 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Use a slug of up to 63 lowercase letters, digits and single hyphens, starting with a letter.");
  }
  if (!isProvider(provider)) throw new Error(`Choose a provider: ${providerIds.join(", ")}.`);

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
  const { name, host, signIn } = providers[provider];
  const placeholders = {
    __SKIN_SLUG__: slug,
    __SKIN_NAME__: slug.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" "),
    __PROVIDER_NAME__: name,
    __PROVIDER_HOST__: host,
    __SIGN_IN_LABEL__: signIn,
  };
  const render = (value: string): string =>
    Object.entries(placeholders).reduce((text, [placeholder, replacement]) => text.replaceAll(placeholder, replacement), value);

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
