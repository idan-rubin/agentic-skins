import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

export async function collectAssets(): Promise<Record<string, readonly [string, string]>> {
  const readPublic = (name: string) => readFile(new URL('../public/' + name, import.meta.url), 'utf8');
  const [home, journal, styles, client] = await Promise.all([
    readPublic('home.html'),
    readPublic('journal.html'),
    readPublic('styles.css'),
    build({
      entryPoints: ['src/web/journal.ts'], bundle: true, write: false,
      platform: 'browser', format: 'esm', target: 'es2022',
    }),
  ]);
  return {
    '/home.html': ['text/html; charset=utf-8', home],
    '/journal.html': ['text/html; charset=utf-8', journal],
    '/styles.css': ['text/css; charset=utf-8', styles],
    '/journal.js': ['text/javascript; charset=utf-8', client.outputFiles[0]!.text],
  };
}
