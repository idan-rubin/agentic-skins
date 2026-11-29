import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** The whole skin as one artifact page: markup, styles and the bundled script. */
export async function buildPage(): Promise<string> {
  const [page, script] = await Promise.all([
    readFile(new URL('../public/journal.html', import.meta.url), 'utf8'),
    build({
      entryPoints: [fileURLToPath(new URL('../src/web/journal.ts', import.meta.url))], bundle: true, write: false,
      platform: 'browser', format: 'iife', target: 'es2022',
    }),
  ]);
  return page.replace('<script></script>', () => '<script>\n' + script.outputFiles[0]!.text + '</script>');
}

if (import.meta.main) {
  // The built folder is the skill Claude installs: its instructions and the page it publishes.
  const skill = new URL('../dist/__SKIN_SLUG__/', import.meta.url);
  await mkdir(skill, { recursive: true });
  await writeFile(new URL('journal.html', skill), await buildPage());
  await copyFile(new URL('../skills/__SKIN_SLUG__/SKILL.md', import.meta.url), new URL('SKILL.md', skill));
}
