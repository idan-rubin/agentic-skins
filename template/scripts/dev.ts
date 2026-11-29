import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { collectAssets } from './assets.ts';
import { openDatabase } from './sqlite.ts';
import type { Host } from '../src/server/host.ts';
import { createWorker } from '../src/server/worker.ts';

const port = Number(process.env.PORT ?? 4310);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
const origin = new URL('http://127.0.0.1:' + port);
await mkdir('.local', { recursive: true });
const database = openDatabase('.local/journal.sqlite');

/** A stand-in host for this machine. It signs one fictional reader in and out with a cookie. */
const localHost: Host = {
  async account(request) {
    const cookies = (request.headers.get('cookie') ?? '').split(';').map(value => value.trim());
    return cookies.includes('demo_reader=1') ? 'local-reader' : null;
  },
  signIn: () => '/local/signin',
  signOut: () => '/local/signout',
  respond(request) {
    const path = new URL(request.url).pathname;
    const signIn = path === '/local/signin';
    if (request.method !== 'GET' || (!signIn && path !== '/local/signout')) return;
    return new Response(null, {
      status: 302,
      headers: {
        Location: signIn ? '/journal' : '/',
        'Cache-Control': 'no-store',
        'Set-Cookie': 'demo_reader=' + (signIn ? '1' : '; Max-Age=0') + '; Path=/; HttpOnly; SameSite=Strict',
      },
    });
  },
};

const worker = createWorker(await collectAssets(), () => localHost);
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url ?? '/', origin);
    if (incoming.headers.host !== origin.host || url.origin !== origin.origin) {
      outgoing.writeHead(400).end();
      return;
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
    }
    const init: RequestInit & { duplex?: 'half' } = { method: incoming.method, headers };
    if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
      init.body = Readable.toWeb(incoming) as ReadableStream<Uint8Array<ArrayBuffer>>;
      init.duplex = 'half';
    }
    const response = await worker.fetch(new Request(url, init), { DB: database });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end('Local journal unavailable');
  }
});
server.once('close', () => database.close());
server.listen(port, origin.hostname, () => console.log('Local demo (one fictional reader): ' + origin.href));
