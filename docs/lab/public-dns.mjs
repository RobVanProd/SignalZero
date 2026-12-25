// The simulated internet's DNS resolver for the lab: the same four names as src/content/district.js, NXDOMAIN for the rest.
import dgram from 'node:dgram';
const A = { 'backup.example.net': [203, 0, 113, 20], 'portal.example.net': [203, 0, 113, 80], 'sip.example.net': [203, 0, 113, 50], 'resolver.example.net': [203, 0, 113, 53] };
const server = dgram.createSocket('udp4');
server.on('message', (m, from) => {
  const labels = [];
  let p = 12;
  while (m[p]) { labels.push(m.subarray(p + 1, p + 1 + m[p]).toString().toLowerCase()); p += m[p] + 1; }
  const question = m.subarray(12, p + 5);
  const addr = A[labels.join('.')];
  const isA = m.readUInt16BE(p + 1) === 1;
  const head = Buffer.from([m[0], m[1], 0x81, addr ? 0x80 : 0x83, 0, 1, 0, addr && isA ? 1 : 0, 0, 0, 0, 0]);
  const answer = addr && isA ? Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 1, 44, 0, 4, ...addr]) : Buffer.alloc(0); // TTL 300
  server.send(Buffer.concat([head, question, answer]), from.port, from.address);
});
server.bind(53, '203.0.113.53');
