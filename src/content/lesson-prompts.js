// Shared lesson cards. Each console button carries its own plain-language explanation.
export const line = (dev, text, ...words) => ({ dev, text, words });
export const pc = (text, ...words) => line('PC-A', text, ...words);
export const question = (q, a, b, why, right = 0, misconception) => ({
  q, options: [a, b].map((text, i) => ({ text, why, correct: i === right, misconception: i === right ? null : misconception })),
});
export const ladder = (...parts) => parts.map((text, i) => ({ kind: ['concept','evidence','action'][i], text }));
export const fresh = (variant, fault, released) => ({ variant, fault, released });
export const saw = (c, type, host, test = () => true) => c.events.some(e => e.type === type && e.host === host && test(e));
export const echo = (dev, ip) => line(dev, 'ping -n 1 ' + ip, ['ping', 'Ask for an ICMP echo reply.'], ['-n 1', 'Send one request.'], [ip, 'Target address. No name lookup needed.']);
export const enable = dev => line(dev, 'enable', ['enable', 'Move from the > prompt to the privileged # prompt.']);
export const configure = dev => line(dev, 'configure terminal', ['configure terminal', 'Make live changes from this console. Look for (config)#.']);
export const end = dev => line(dev, 'end', ['end', 'Leave configuration mode. You can now run show commands.']);
export const change = dev => [enable(dev), configure(dev)];
export const port = (dev, name, meaning) => line(dev, 'interface ' + name, ['interface', 'Select one port to change.'], [name, meaning]);
