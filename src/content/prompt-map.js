// Teach the difference between a command prompt and a destination on
// the network. The guide knows the active shell, never the ticket answer.
import { activeSession, prompt } from '../cli/index.js';
import { iosInputModes } from '../cli/ios.js';

const areas = {
  if: ['Interface', 'Select the intended port with interface and its name. Check its label before editing.'],
  'if-ghost': ['Unsupported interface', 'This interface is outside the simulator. Use exit to return to global configuration.'],
  vlan: ['VLAN', 'Select the VLAN number. This mode names the network. Assigning a port to it is a separate interface setting.'],
  'router-ospf': ['OSPF process', 'Select the routing process with router ospf and its local process number.'],
  line: ['Management line', 'Select the console or the virtual terminal lines that accept remote management.'],
  'acl-ext': ['Extended IPv4 access list', 'Select a named extended list to edit its entries. Attaching the list to an interface is a separate step.'],
  'acl-std': ['Standard IPv4 access list', 'Select a named standard list to edit its source address entries.'],
  acl6: ['IPv6 access list', 'Select a named IPv6 list to edit its entries. Check which address family you are testing.'],
};

// A section with a prompt of its own that the console opens and does not simulate, such as a DHCP pool on a router.
const outside = ['Unsupported section', 'This part of the configuration is outside the simulator. Correct lines are accepted here and change nothing.'];
const areaOf = mode => areas[mode] || (mode.startsWith('section-') ? outside : undefined);

function selection(s) {
  const ctx = s.ctx;
  if (ctx.range) return ctx.range.join(', ');
  if (ctx.vlans) return ctx.vlans.join(', ');
  if (ctx.line) return ctx.line === 'vty' ? 'VTY' : 'Console';
  if (ctx.pid != null) return 'Process ' + ctx.pid;
  return ctx.iface || ctx.sub || ctx.acl || ctx.acl6;
}

function iosMap(d,s) {
  const base = d.hostname;
  const rows = [
    ['user', base + '>', 'User EXEC', 'Inspect the device with basic show commands. Type enable to move to the privileged prompt.'],
    ['exec', base + '#', 'Privileged EXEC', 'Read the running configuration here. Use configure terminal to edit live settings or disable to return to >.'],
    ['config', base + '(config)#', 'Global configuration', 'Changes take effect on the running device. Choose a specific interface or section. Use end to return to #.'],
  ];
  if (areaOf(s.mode)) {
    const [name,tip] = areaOf(s.mode);
    const target = selection(s);
    const suffix = s.ctx.sub ? 'subif' : s.ctx.range ? 'if-range' : 'if';
    rows.push([s.mode, null, name + (target ? ' · ' + target : ''),
      (s.mode === 'if' ? 'The (config-' + suffix + ')# prompt does not show the port number. Verify your selection before editing it.' : tip) +
      ' Use exit to move up one level, or end to return to privileged EXEC.']);
  } else rows.push(['if', base + '(config-if)#', 'Interface configuration',
    'For example, interface Gi0/1 selects one physical port when it exists. Use exit to move up one level.']);
  return rows;
}

const hosts = {
  linux: [
    ['ip -4 addr', 'Find the interface', 'Look for inet and a prefix on the connected interface. The loopback 127.0.0.1 stays on this host.'],
    ['ip route', 'Find the next hop', 'A route with via uses a gateway. A directly connected route can send a frame to a neighbor.'],
    ['ping -c 1 <address>', 'Send one echo', 'Replace <address> with a destination. Linux uses -c for the count. A reply tests the IP path.'],
  ],
  windows: [
    ['ipconfig /all', 'Find the adapter', 'Check its address, mask, default gateway and DNS servers. A media message can point to a local link problem.'],
    ['route print', 'Read the routes', 'Look for the connected network and the default route. Windows uses the route with the longest matching prefix.'],
    ['ping -n 1 <address>', 'Send one echo', 'Replace <address> with a destination. Windows uses -n for the count. A reply does not prove the application works.'],
  ],
};

// Only explain a rejected line printed at this very prompt. A failed probe,
// a note, an earlier shell or a blank console is not a syntax error.
function lastRejection(lines, label) {
  const i = lines.findLastIndex(l=>l.t==='cmd');
  if (i < 0 || lines[i].prompt !== label || !lines[i].text?.trim()) return;
  const output = lines.slice(i+1).filter(l=>l.t==='out').map(l=>l.text).join('\n');
  if (!/^% (?:Ambiguous command|Invalid input detected|Unrecognized command|Incomplete command|Unknown command or computer name)|not recognized as an internal|command not found|^Command '.*' not found|^Object ".*" is unknown/m.test(output)) return;
  return { line:lines[i].text.trim(), output };
}

function wrongMode(d,s,line,output) {
  const modes = iosInputModes(d,line);
  if (!modes.length && /^% Ambiguous command/m.test(output)) return ['Several commands match', 'Use more letters of the keyword. A question mark after a partial word lists possible completions.'];
  if (!modes.length && /^% Incomplete command/m.test(output)) return ['Another word is required', 'Recall the line with the up arrow. Add a space and type ? to see the choices for the next word.'];
  if (modes.includes(s.mode)) return ['Check the argument', 'The command fits this mode. Check the caret, the interface name and any filter after the vertical bar.'];
  if (modes.includes('exec')) {
    if (s.mode === 'user') return ['Use privileged EXEC', 'Your prompt ends in >. Type enable. When you see # without parentheses, retry the command.'];
    const show = /^(?:sh|sho|show)\s/i.test(line);
    return ['Use the # prompt', 'Type end to leave configuration, then retry the command.' +
      (show ? ' To inspect without leaving configuration, put do before show.' : '')];
  }
  const first = s.mode==='user' ? 'Type enable, then configure terminal.' :
    s.mode==='exec' ? 'Type configure terminal.' :
    s.mode==='config' ? 'You are in global configuration.' : 'Use exit to return to global configuration.';
  if (modes.includes('config')) return ['Use global configuration', first + ' Look for (config)#, then enter the command.'];
  const choices = modes.filter(m=>areas[m] && m!=='if-ghost');
  if (choices.length === 1) {
    const [where, why] = areas[choices[0]];
    return [where + ' command', first + ' ' + why];
  }
  if (choices.length && choices.every(m=>m.startsWith('acl'))) return ['Select an access list', first + ' Check the list name and address family, then enter the matching list before editing a rule.'];
  if (/^(?:ipconfig|tracert|netsh)\b/i.test(line)) return ['Windows command', 'Open the Windows desk console for this command. On this device, type ? to see the IOS choices.'];
  if (/^(?:systemctl|journalctl|ip neigh|ip -4 addr)\b/i.test(line)) return ['Linux command', 'Use the Linux host console. This prompt belongs to an IOS device.'];
  if (/^% Unknown command or computer name/m.test(output)) return ['Check the spelling', 'The device knows no command with this name. It took the word for the name of a computer and found none. Type ? to see the commands at this prompt.'];
  return ['Read the caret', 'The ^ marks where the device stopped parsing. Use ? to see the words available on this device at this prompt. The simulator implements a subset of IOS.'];
}

function hostIssue(os, line) {
  if (/^(?:sh(?:ow)?\s|conf(?:igure)?\s+t|enable$|interface\s)/i.test(line))
    return ['Check the device', 'That looks like an IOS command. Use the console on the switch or router you want to inspect.'];
  if (os==='linux' && /^ipconfig\b/i.test(line))
    return ['Check the operating system', 'ipconfig is a Windows command. On this Linux host use ip -4 addr to read IPv4 addresses and ip route to see the gateway.'];
  if (os==='windows' && /^ip\s+(?:route|addr|-4|neigh)/i.test(line))
    return ['Check the operating system', 'That is Linux syntax. On Windows use ipconfig /all for the adapter or route print for the routing table.'];
  return ['Check the command name', 'Type help to see the commands this simulated host understands. The same tool may use different options on other operating systems.'];
}

export function promptMap(eng, session, lines = []) {
  const s = activeSession(session);
  if (s.ssh?.pending || s.pending || s.confirm) return null;
  const dev = eng.s.devices[s.dev];
  const label = prompt(eng,session), remote = s!==session;
  const ios = s.os === 'ios';
  const rejected = lastRejection(lines,label);
  const issue = rejected && (ios ? wrongMode(dev,s,rejected.line,rejected.output) : hostIssue(s.os,rejected.line));
  const rows = ios ? iosMap(dev,s).map(([mode,mark,name,note])=>({
    mark:mark || label, name, note, here:mode===s.mode,
  })) : hosts[s.os].map(([mark,name,note])=>({mark,name,note}));
  return { label, id:s.dev, remote, rows, issue, os:ios?'IOS':s.os==='windows'?'Windows':'Linux',
    current:ios ? rows.find(r=>r.here)?.name : s.os==='linux'?'Linux shell':'Windows command prompt',
    footer:ios?'Leaving configuration keeps the live changes. At privileged EXEC, copy running-config startup-config saves them for restart. Press Enter at the file name it asks for.' :
      'The prompt identifies the shell. Type just the command after it. Use the up arrow to recall a previous line or help for supported tools.' };
}
