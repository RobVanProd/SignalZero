// Serve only the built games on a private loopback port, like GitHub Pages.
// SZ_FILE=1 runs the same checks on a downloaded copy in a browser that allows file URLs.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const games = new Map(['signal-zero.html', 'relief-shift.html'].map(file =>
  ['/' + file, readFileSync(new URL('../../dist/' + file, import.meta.url))]));
const preview = createServer((request, response) => {
  const bytes = games.get(request.url.split('?')[0]);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(bytes);
});
if (!process.env.SZ_FILE) await new Promise(resolve => preview.listen(0, '127.0.0.1', resolve));
preview.unref();

export function at(file = 'signal-zero.html') {
  const root = process.env.SZ_FILE ? new URL('../../dist/', import.meta.url) : 'http://127.0.0.1:' + preview.address().port + '/';
  return new URL(file, root).href;
}
