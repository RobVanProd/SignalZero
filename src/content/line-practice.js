// Keep the task and its supplied operands visible while the learner
// recalls the syntax. Never pick addresses or ports from hidden state.
export function linePractice(cmd) {
  const { text } = cmd;
  const kind = /^(enable|configure terminal|end|exit|interface |line vty )/.test(text) ? 'Select a mode' :
    /^copy /.test(text) ? 'Save' :
    /^(ping |curl |tracert |dig |nslookup |test |dhcpd |named-checkzone )/.test(text) ? 'Test' :
    /^(show |ipconfig \/(?:all|displaydns)|ip neigh|ip -4 addr|ip route(?:$| get)|route print|journalctl |systemctl status |netsh )/.test(text) ? 'Inspect' : 'Change';
  // Count, IP address or prefix, interface, service, URL, file, list name.
  const values = text.split(/\s+/).filter(w =>
    /^(?:[\d]|(?:g|gi)\d+\/|\/etc\/|https:\/\/|@\d|[\w.-]+\.example$)/i.test(w) ||
    /^(?:isc-dhcp-server|named|nginx|rsyslog|freeradius|STAFF|VISITORS|REPLIES|domain|nd-na|nd-ns)$/.test(w));
  const clues = cmd.words.map(([,meaning])=>meaning);
  return { kind, clues, values };
}

export function nextLine(flags, commands) {
  const tried = flags.tried || [];
  const first = commands.findIndex((_,i)=>!tried.includes(i));
  return first === -1 ? commands.length - 1 : first;
}
