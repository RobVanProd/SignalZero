// Small networks for practicals with consoles. The engine and the consoles are the game's own, so what works here
// works there, and a task can be checked against the state of the network instead of against typed text.
//
//   const eng = lab({
//     R1:  { router: { 'Gi0/0': '203.0.113.2/30', 'Gi0/1.10': { vlan: 10, ip: '10.1.10.1/24' } }, routes: [['0.0.0.0/0', '203.0.113.1']] },
//     SW1: { switch: { 'Gi0/1': { trunk: [10, 20] }, 'Gi0/5': { access: 10, desc: 'PC1' } }, vlans: { 10: 'OFFICE', 20: 'VOICE' } },
//     PC1: { pc: 'windows', ip: '10.1.10.20/24', gw: '10.1.10.1' },
//     SRV: { pc: 'linux', ip: '10.1.10.5/24', gw: '10.1.10.1', listen: ['tcp/443', 'tcp/22'] },
//   }, ['R1 Gi0/1 - SW1 Gi0/1', 'PC1 - SW1 Gi0/5', 'SRV - SW1 Gi0/6']);
//
// router ports: 'address/len' or { ip, desc, down, nat: 'inside'|'outside', helpers: ['10.1.1.5'] }
// switch ports: { trunk: 'all' | [vlans], native, access, desc, down, speed, duplex }; ports not named exist and are free
// pc: ip and gw, or dhcp: true (there is no DHCP server here, so such a PC ends up with a 169.254 address, or, with
// Linux, without one). Give every device a name that says what it is.
import { Engine } from '../engine/engine.js';
import { device, addPort, link, resetDeviceCounter } from '../engine/model.js';
import { parseIp, parseCidr } from '../engine/ipv4.js';
import { dhcpClient, applyDhcpResult } from '../engine/services.js';

const addr = text => { const [a, len] = text.split('/'); return { addr: parseIp(a), len: Number(len) }; };

export function lab(devices, cables, { ports = 12 } = {}) {
  resetDeviceCounter();
  const D = {}, L = {};
  for (const [id, x] of Object.entries(devices)) {
    if (x.router) {
      const d = (D[id] = device(id, 'router', 'ios', { model: 'CISCO2911/K9', role: x.role || 'Router' }));
      for (const [name, v] of Object.entries(x.router)) {
        const o = typeof v === 'string' ? { ip: v } : v || {};
        const parent = name.split('.')[0];
        if (!d.ports[parent]) addPort(d, parent, { adminUp: true });
        const cfg = { ip: o.ip ? addr(o.ip) : null, description: o.desc || '', adminUp: !o.down, nat: o.nat || null, helpers: (o.helpers || []).map(parseIp), aclIn: o.aclIn || null, aclOut: o.aclOut || null };
        if (name.includes('.')) d.subifs[name] = { name, parent, vlan: o.vlan, native: !!o.native, proxyArp: false, unreachables: true, ...cfg };
        else Object.assign(d.ports[name], cfg);
      }
      addPort(d, 'Con0', { kind: 'console' });
      for (const [net, nh, ad] of x.routes || []) { const c = parseCidr(net); d.routes.push({ net: c.addr ?? c.net ?? c.ip, len: c.len, nh: parseIp(nh), ...(ad ? { ad } : {}) }); }
    } else if (x.switch) {
      const d = (D[id] = device(id, 'switch', 'ios', { model: 'WS-C3560G-24PS', role: x.role || 'Switch' }));
      for (let i = 1; i <= (x.ports || ports); i++) addPort(d, `Gi0/${i}`);
      addPort(d, 'Con0', { kind: 'console' });
      d.vlans = { 1: 'default', ...(x.vlans || {}) };
      if (x.priority) d.stp.priority = { ...x.priority };
      for (const [name, o] of Object.entries(x.switch)) {
        const p = d.ports[name];
        if (!p) throw new Error(`${id} has no port ${name}`);
        if (o.trunk) Object.assign(p, { mode: 'trunk', allowed: o.trunk, native: o.native || 1 });
        if (o.access) Object.assign(p, { mode: 'access', accessVlan: o.access });
        Object.assign(p, { description: o.desc || '', adminUp: !o.down, portfast: !!o.portfast }, o.speed ? { speed: o.speed } : {}, o.duplex ? { duplex: o.duplex } : {});
      }
    } else {
      const d = (D[id] = device(id, 'host', x.pc || 'windows', {
        role: x.role || 'Computer', services: Object.fromEntries((x.listen || []).map(l => { const [proto, port] = l.split('/'); return [`svc-${proto}-${port}`, { kind: 'tcp', unit: `svc-${port}`, active: true, listen: [{ proto, port: Number(port) }] }]; })),
        ipcfg: x.dhcp ? { dhcp: true, static: null, v6Disabled: true } : { dhcp: false, v6Disabled: true, static: { ...addr(x.ip), gw: x.gw ? parseIp(x.gw) : null, routes: [], dns: (x.dns || []).map(parseIp) } },
      }));
      addPort(d, 'eth0', { mac: x.mac });
      if (!x.mac) delete d.ports.eth0.mac;
      if (!d.ports.eth0.mac) d.ports.eth0.mac = d.mac.slice(0, 10) + '01';
    }
  }
  cables.forEach((c, i) => {
    const [a, b] = c.split(' - ').map(e => { const [dev, port] = e.trim().split(/\s+/); if (!D[dev]) throw new Error(`cable to a device that does not exist: ${dev}`); return [dev, port || 'eth0']; });
    L[`c${i + 1}`] = link(`c${i + 1}`, a, b, { lengthM: 3 });
  });
  const eng = new Engine({ devices: D, links: L, params: { site: 0, vlans: {} }, bench: 'lab' });
  eng.ensure();
  eng.converge();
  for (const d of Object.values(eng.s.devices)) if (d.ipcfg?.dhcp) applyDhcpResult(eng, d, dhcpClient(eng, d, { mode: 'discover' }));
  eng.s.changeLog = [];
  return eng;
}

/** Does it get through? reach(eng, 'PC1', '10.1.20.5') pings; reach(eng, 'PC1', '10.1.20.5', 'tcp', 443) connects. */
export function reach(eng, from, dst, proto = 'icmp', port) {
  const r = eng.probe({ from, dst: typeof dst === 'string' ? parseIp(dst) : dst, proto, dport: port });
  if (r.status !== 'ok') return false;
  return proto === 'tcp' ? r.kind === 'syn-ack' : proto === 'udp' ? r.kind === 'udp-reply' : r.kind === 'reply';
}
