// Local-only playtest log. Nothing is sent anywhere; the player can export it as a JSON file. What the log says is
// worked out in playtest.js, with the definitions of the pre-registered playtests.
import { campaignReport, lessonReport } from './playtest.js';

export const TELEMETRY_KEY = 'signalzero.telemetry.v1';
/** Bumped when the meaning of a logged field changes, so that logs are never compared across meanings. */
export const INSTRUMENT = 2;
const MAX_EVENTS = 6000;

// Commands that only look. Whether a command changed the network is not guessed from its text: the engine knows.
const LOOKS = new RegExp(`^(${[
  'sh|sho|show', 'ping6?', 'trace\\w*', 'pathping', 'mtr', 'nslookup', 'dig', 'host', 'curl', 'wget',
  'ipconfig(\\s*/(all|displaydns))?\\s*$', 'route\\s+print', 'arp(?!.*\\s-[ds]\\b)', 'netstat', 'getmac', 'hostname', 'netsh\\s.*\\bshow',
  'cat|less|more|head|tail|grep|ls', 'journalctl', 'systemctl(\\s+-\\S+)*(\\s*$|\\s+(status|show|is-\\w+|list-\\S+|cat)\\b)', 'service\\s+(--status-all|\\S+\\s+status)', 'rndc\\s+(status|zonestatus)', 'netplan\\s+(get|status)', 'ss', 'tcpdump', 'rdisc6', 'resolvectl(\\s+(status|query))?',
  // Linux "ip route" looks; "ip route 0.0.0.0 ..." and "ip address 10.0.0.1 ..." are Cisco configuration
  'ip(\\s+-\\S+)*\\s+(a|addr|address|l|link|r|ro|route|n|neigh|neighbor)\\b(?!\\s+(\\d|dhcp))(?!.*\\b(add|del|delete|change|replace|append|flush|set)\\b)',
  'dhcpd\\s+-t', 'dhcp-lease-list', 'named-check\\w+', 'nginx\\s+-t', 'test\\s+cable\\S*',
].join('|')})(\\s|/|$)`, 'i');

/**
 * empty | help | rejected (the shell refused it) | change (the network changed) | unsimulated (a real command, but the
 * simulator has no answer to it) | diagnostic (it only looked) | other
 */
export function classify(line, { unknown = false, changed = false, unsimulated = false } = {}) {
  const l = line.trim().replace(/^(sudo|do)\s+/i, '');
  if (!l) return 'empty';
  if (/^help$/i.test(l) || l.endsWith('?')) return 'help';
  if (unknown) return 'rejected';
  if (changed) return 'change';
  if (unsimulated) return 'unsimulated';
  return LOOKS.test(l.split(/\s*\|/)[0]) ? 'diagnostic' : 'other'; // "ipconfig /all | findstr DNS" looks as well
}

/** The sessions of a stored log that can be read; one damaged entry must not stop the game. */
const intact = saved => (saved?.v === 1 && Array.isArray(saved.sessions) ? saved.sessions.filter(s => s && s.id && Number.isFinite(s.start) && Array.isArray(s.events)) : []);

export class Telemetry {
  constructor(saved, clock = Date.now) {
    this.clock = clock;
    this.data = { v: 1, sessions: intact(saved) };
    this.session = { id: Math.random().toString(36).slice(2, 10), start: clock(), inst: INSTRUMENT, last: 0, ua: typeof navigator !== 'undefined' ? navigator.userAgent : 'node', events: [] };
    this.data.sessions.push(this.session);
    if (this.data.sessions.length > 30) this.data.sessions.splice(0, this.data.sessions.length - 30);
  }

  log(type, data = {}) {
    this.alive();
    // Never drop old events: the first ones carry the start of the campaign. A full log says so instead.
    if (this.session.events.length >= MAX_EVENTS) { this.session.full = true; return; }
    this.session.events.push({ dt: this.clock() - this.session.start, type, ...data });
  }

  /** Someone is looking at the page now. Without this, giving up in silence would look like nothing. */
  alive() { this.session.last = this.clock() - this.session.start; }

  command(host, line, { unknown = false, changed = false, unsimulated = false } = {}) { this.log('command', { host, kind: classify(line, { unknown, changed, unsimulated }), unknown, len: line.length }); }

  /** What another tab of the same browser has written. Its sessions are taken over, this page's own one is not touched. */
  absorb(saved) {
    const other = intact(saved).filter(s => s.id !== this.session.id);
    const seen = new Set([...other.map(s => s.id), this.session.id]);
    this.data.sessions = [...this.data.sessions.filter(s => !seen.has(s.id)), ...other, this.session].sort((a, b) => a.start - b.start);
  }

  /** Make room when the browser's storage is full: the oldest page load goes first. */
  dropOldest() {
    const i = this.data.sessions.findIndex(s => s !== this.session);
    if (i < 0) return false;
    this.data.sessions.splice(i, 1);
    return true;
  }

  export() {
    return JSON.stringify({
      exportedAt: new Date(this.clock()).toISOString(),
      note: 'SIGNAL//ZERO local playtest log. Contains your browser user-agent, and the commands and answers you typed in apprenticeship lessons; nothing else personal.',
      campaign: campaignReport(this.data),
      lesson: lessonReport(this.data),
      raw: this.data,
    }, null, 2);
  }
}
