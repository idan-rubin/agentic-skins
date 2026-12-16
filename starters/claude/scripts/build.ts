import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { metadata, page } from '../src/web/page.ts';

// Only the local stylesheet and bundled entry point belong in these raw text elements.
function inline(tag: 'style' | 'script', source: string): string {
  if (source.toLowerCase().includes('</' + tag)) throw new Error('Unexpected closing ' + tag + ' tag');
  return '<' + tag + '>\n' + source + '\n</' + tag + '>';
}

export async function buildPage(): Promise<string> {
  const [styles, script] = await Promise.all([
    readFile(new URL('../public/styles.css', import.meta.url), 'utf8'),
    build({
      entryPoints: [fileURLToPath(new URL('../src/web/journal.ts', import.meta.url))], bundle: true, write: false,
      platform: 'browser', format: 'iife', target: 'es2022',
    }),
  ]);
  return [
    metadata(),
    inline('style', styles),
    page(),
    inline('script', script.outputFiles[0]!.text),
  ].join('\n');
}

export async function buildSkill(dist: URL): Promise<void> {
  const folder = new URL('__SKIN_SLUG__/', dist);
  const page = Buffer.from(await buildPage());
  const instructions = await readFile(new URL('../skills/__SKIN_SLUG__/SKILL.md', import.meta.url));
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('journal.html', folder), page);
  await writeFile(new URL('SKILL.md', folder), instructions);
  const archive = zipSync({ '__SKIN_SLUG__': { 'journal.html': page, 'SKILL.md': instructions } });
  await writeFile(new URL('__SKIN_SLUG__.zip', dist), archive);
}

if (import.meta.main) await buildSkill(new URL('../dist/', import.meta.url));
