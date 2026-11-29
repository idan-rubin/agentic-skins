import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { collectAssets } from './assets.ts';

const assets = await collectAssets();
await mkdir('dist/server', { recursive: true });
await build({
  stdin: {
    contents: [
      'import { createWorker } from "./src/server/worker.ts";',
      'export default createWorker(' + JSON.stringify(assets) + ');',
    ].join('\n'),
    resolveDir: process.cwd(), sourcefile: 'site-entry.ts', loader: 'ts',
  },
  bundle: true, outfile: 'dist/server/index.js',
  format: 'esm', platform: 'browser', target: 'es2022',
});
