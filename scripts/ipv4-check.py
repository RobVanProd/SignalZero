#!/usr/bin/env python3
"""Checks the IPv4 questions of the exam course (src/exam/ipv4-drills.js) without using any of the game's code.

Reads every question as a player would, works out the answer from its text with Python's ipaddress module, and tests
every wrong option and every sentence with a number in it. A sentence this script does not know is a problem too.

Usage: python3 scripts/ipv4-check.py [variants per drill, 500 by default] [--break]
--break makes every key wrong first. Then every single question has to be caught, or the check is worth nothing.
"""
import ipaddress as ip
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DUMP = """
import { IPV4_DRILLS } from './src/exam/ipv4-drills.js';
import { rngOf } from './src/exam/rng.js';
const out = [];
for (const d of IPV4_DRILLS) for (const key of d.each ? Object.keys(d.each) : [null]) for (let s = 0; s < %d; s++) out.push({ drill: d.id, key, seed: s, ...d.make(rngOf(d.id, key, s), key) });
process.stdout.write(JSON.stringify(out));
"""
ADDR = r'(\d+\.\d+\.\d+\.\d+)'
NTH = ['first', 'second', 'third', 'fourth', 'fifth']
WORD = {'one': 1, 'two': 2, 'four': 4, 'eight': 8}


def net(address, length): return ip.ip_network(f'{address}/{length}', strict=False)
def num(text): return int(text.replace(',', ''))
def usable(length): return 2 ** (32 - length) - 2
def mask(length): return str(ip.ip_network(f'0.0.0.0/{length}').netmask)
def octets(address): return [int(x) for x in str(address).split('.')]
def prefix_of(text): return ip.ip_network(f'0.0.0.0/{text}').prefixlen


class Problem(Exception):
    pass


def need(ok, what):
    if not ok:
        raise Problem(what)


def sentences(options, rules):
    """Every reason next to a wrong option must fit one of the rules, and the rule must hold for that option."""
    for option, reason in options.items():
        for pattern, holds in rules:
            m = re.search(pattern, reason)
            if m:
                need(holds(m, option), f'not true for {option}: {reason}')
                break
        else:
            raise Problem(f'unknown sentence next to {option}: {reason}')


def method(why, address, length):
    """The way to the answer, as the page teaches it: 256 minus the last mask octet gives the size of the blocks."""
    n = net(address, length)
    m = re.match(r'/(\d+) is ' + ADDR + r', and 256 \u2212 (\d+) = (\d+): networks start at multiples of (\d+)(?: in the (\w+) octet)?\. (\d+) is in the block from (\d+) to (\d+)\.', why)
    if not m:
        m = re.match(r'/(\d+) ends exactly after the (\w+) octet', why)
        return bool(m) and int(m[1]) == length == 8 * (NTH.index(m[2]) + 1)
    i = NTH.index(m[6]) if m[6] else 3
    last = octets(n.netmask)[i]
    return (int(m[1]) == length and m[2] == str(n.netmask) and int(m[3]) == last and int(m[4]) == int(m[5]) == 256 - last and int(m[7]) == octets(address)[i]
            and int(m[8]) == octets(n.network_address)[i] and int(m[9]) == octets(n.broadcast_address)[i])


def limits(q, right, wrong):
    m = re.match(r'A host has the IP address ' + ADDR + r'/(\d+)\. (What|Which of the following) is (.*) of its subnet\?$', q['q'])
    address, length = m[1], int(m[2])
    n = net(address, length)
    need(ip.ip_address(address) not in (n.network_address, n.broadcast_address), 'the host has a network or broadcast address')
    need((m[3] == 'What') == ('type' in q), 'asks for one of the following, and none follow')
    asked = {'the network address': lambda v: v.network_address, 'the broadcast address': lambda v: v.broadcast_address,
             'the first usable host address': lambda v: v.network_address + 1, 'the last usable host address': lambda v: v.broadcast_address - 1}[m[4]]
    need(right == str(asked(n)), f'should be {asked(n)}')
    named = {'the network address': n.network_address, 'the broadcast address': n.broadcast_address, 'the first usable host address': n.network_address + 1, 'the last usable host address': n.broadcast_address - 1}
    sentences(wrong, [
        (r'^That would be right for /(\d+), but the prefix is /(\d+)\.$', lambda s, o: int(s[2]) == length and str(asked(net(address, int(s[1])))) == o),
        (r'^That is (the .*) of this subnet\.$', lambda s, o: str(named[s[1]]) == o),
        (r'^That is where the next network begins\.$', lambda s, o: str(n.broadcast_address + 1) == o),
    ])
    end = re.search(r'The network address is ' + ADDR + ', the broadcast address is ' + ADDR + ', and the hosts are in between', q['why'])
    need(method(q['why'], address, length) and (end[1], end[2]) == (str(n.network_address), str(n.broadcast_address)), 'the explanation')


def hosts(q, right, wrong):
    m = re.search(r'the prefix /(\d+)', q['q'])
    length = int(m[1]) if m else prefix_of(re.search(ADDR, q['q'])[1])
    everything = 2 ** (32 - length)
    need(num(right) == usable(length) == sum(1 for _ in net('10.0.0.0', length).hosts()), f'should be {usable(length)}')
    size = {'twice the size': -1, 'half the size': 1, 'four times the size': -2, 'a quarter of the size': 2}
    sentences(wrong, [
        (r'^That is a /(\d+), (.*)\.$', lambda s, o: int(s[1]) == length + size[s[2]] and num(o) == usable(int(s[1]))),
        (r'^Two of these are not usable: the network address and the broadcast address', lambda s, o: num(o) == everything),
        (r'^Two addresses are not usable, not one: the network address and the broadcast address', lambda s, o: num(o) == everything - 1),
        (r'^Only two addresses are subtracted\.', lambda s, o: num(o) == everything - 3),
    ])
    m = re.match(r'/(\d+) leaves (\d+) bits for the host portion, and 2 to the power of (\d+) is ([\d,]+)\. Without the network address and the broadcast address, ([\d,]+) are usable\.$', q['why'])
    need(int(m[1]) == length and int(m[2]) == int(m[3]) == 32 - length and num(m[4]) == everything and num(m[5]) == usable(length), 'the explanation')


def fit(q, right, wrong):
    wanted = num(re.match(r'A new subnet must accommodate ([\d,]+) [a-z ]+ and their default gateway,', q['q'])[1]) + 1  # the gateway
    best = max(p for p in range(8, 31) if usable(p) >= wanted)
    need(right == f'/{best}', f'should be /{best}')
    part = {'half': 1, 'a quarter': 2}
    sentences(wrong, [
        (r'^It has room for ([\d,]+), and ([\d,]+) are needed', lambda s, o: num(s[1]) == usable(int(o[1:])) < num(s[2]) == wanted),
        (r'^It has room for only ([\d,]+)\.$', lambda s, o: num(s[1]) == usable(int(o[1:])) < wanted),
        (r'^It is large enough, but (half|a quarter) of its ([\d,]+) addresses would be sufficient\.$', lambda s, o: int(o[1:]) == best - part[s[1]] and num(s[2]) == usable(int(o[1:])) and num(s[2]) / 2 ** part[s[1]] >= wanted),
        (r'^That leaves two addresses, enough only for a link between two routers\.$', lambda s, o: o == '/31'),
    ])
    m = re.match(r'([\d,]+) addresses are needed\. /(\d+) offers ([\d,]+), /(\d+) offers ([\d,]+)\.', q['why'])
    need(num(m[1]) == wanted and usable(int(m[2])) == num(m[3]) < wanted <= num(m[5]) == usable(int(m[4])), 'the explanation')


def subnet_mask(q, right, wrong):
    m = re.match(r'Which of the following subnet masks corresponds to the prefix /(\d+)\?$', q['q'])
    if m:
        length = int(m[1])
        need(right == mask(length), f'should be {mask(length)}')
        sentences(wrong, [(r'^That is /(\d+)\.$', lambda s, o: mask(int(s[1])) == o != right)])
    else:
        length = prefix_of(re.search(ADDR, q['q'])[1])
        need(right == f'/{length}', f'should be /{length}')
        sentences(wrong, [(r'^/(\d+) is ' + ADDR + r'\.$', lambda s, o: o == f'/{s[1]}' != right and mask(int(s[1])) == s[2])])
    m = re.match(r'(\d+) bits fill the first (?:(two|three) )?octets? with 255\. (\d+) more (bit makes|bits make) (\d+) in the (\w+)\.', q['why'])
    full, o = {None: 1, 'two': 2, 'three': 3}[m[2]], octets(mask(length))
    need(int(m[1]) == 8 * full and int(m[3]) == length - 8 * full and o[full] == int(m[5]) and NTH[full] == m[6] and o[:full] == [255] * full and (m[3] == '1') == (m[4] == 'bit makes'), 'the explanation')


def neighbors(q, right, wrong):
    m = re.match(r'A workstation has the IP address ' + ADDR + r'/(\d+)\.', q['q'])
    address, length = m[1], int(m[2])
    n = net(address, length)
    for o in [right, *wrong]:
        v = ip.ip_address(o)
        need((v in n) == (o == right), f'{o} and {n}')
        need(o != address and v not in (net(o, length).network_address, net(o, length).broadcast_address), f'{o} is no address of a neighbor')
    sentences(wrong, [(r'^It is (before the start|after the end) of this subnet, so the packet goes to the default gateway\.$', lambda s, o: (s[1] == 'before the start') == (ip.ip_address(o) < n.network_address))])
    end = re.search(r'The usable addresses of this subnet go from ' + ADDR + ' to ' + ADDR, q['why'])
    need(method(q['why'], address, length) and (end[1], end[2]) == (str(n.network_address + 1), str(n.broadcast_address - 1)), 'the explanation')


def cut(q, right, wrong):
    m = re.match('A network administrator divides ' + ADDR + r'/(\d+) into subnets with the prefix /(\d+)\. How many subnets does this create\?$', q['q'])
    if m:
        old, new = ip.ip_network(f'{m[1]}/{m[2]}'), int(m[3])
        count = len(list(old.subnets(new_prefix=new)))
        need(num(right) == count, f'should be {count}')
        sentences(wrong, [
            (r'^That would (?:take|be the result of) /(\d+)\.$', lambda s, o: num(o) == 2 ** (int(s[1]) - old.prefixlen) != count),
            (r'^That is the number of addresses in one /(\d+)\.$', lambda s, o: int(s[1]) == new and num(o) == 2 ** (32 - new) != count),
            (r'^Then nothing would have been divided\.$', lambda s, o: num(o) == 1 and count == 2),
            (r'^This is how many bits are borrowed\. Each of them doubles', lambda s, o: num(o) == new - old.prefixlen > 1),
            (r'^Nothing is subtracted here\.', lambda s, o: num(o) == count - 2),
        ])
        m = re.match(r'From /(\d+) to /(\d+), (\d+) (bit is|bits are) borrowed, and every borrowed bit doubles the number of subnets: (?:([2x ]+) = )?(\d+)\.$', q['why'])
        twos = m[5].split(' x ') if m[5] else ['2']
        need((int(m[1]), int(m[2])) == (old.prefixlen, new) and int(m[3]) == new - old.prefixlen == len(twos) and set(twos) == {'2'} and int(m[6]) == count and (m[3] == '1') == (m[4] == 'bit is'), 'the explanation')
        return
    m = re.match('A network administrator divides ' + ADDR + r'/(\d+) into /(\d+) subnets\. Which of the following is the (\w+) subnet\?$', q['q'])
    old, new, k = ip.ip_network(f'{m[1]}/{m[2]}'), int(m[3]), NTH.index(m[4]) + 1
    row, step = list(old.subnets(new_prefix=new)), 2 ** (32 - new)
    need(k <= len(row) and right == str(row[k - 1]), f'should be {row[k - 1] if k <= len(row) else "nothing"}')
    place = lambda o: (int(ip.ip_network(o).network_address) - int(old.network_address)) // step + 1
    sentences(wrong, [
        (r'^That is the first\. It begins where the original network begins\.$', lambda s, o: place(o) == 1 != k),
        (r'^That is the one before it\.$', lambda s, o: place(o) == k - 1),
        (r'^Counting starts with ' + ADDR + r'/(\d+), so this is one too far\.$', lambda s, o: place(o) == k + 1 and f'{s[1]}/{s[2]}' == str(row[0])),
        (r'^The step is ([\d,]+) addresses here, not ([\d,]+)\.$', lambda s, o: num(s[1]) == step and num(s[2]) == 2 * step and place(o) == 2 * k - 1),
        (r'^That is two too far\.$', lambda s, o: place(o) == k + 2 <= len(row)),
        (r'^It is outside ' + ADDR + r'/(\d+)\.$', lambda s, o: f'{s[1]}/{s[2]}' == str(old) and not ip.ip_network(o).subnet_of(old)),
        (r'^That is three too far\.$', lambda s, o: place(o) == k + 3 <= len(row)),
    ])
    m = re.match(r'Each /(\d+) has ([\d,]+) addresses\. (The first three|The two) subnets are (.*)\.$', q['why'])
    named = re.split(', | and ', m[4])
    need(int(m[1]) == new and num(m[2]) == step and (m[3] == 'The two') == (len(row) == 2) and named == [str(n) for n in row[:3]], 'the explanation')


def summary(q, right, wrong):
    shown = [ip.ip_network(n) for n in re.findall(r'\d+\.\d+\.\d+\.\d+/24', q['q'])]
    nets = [n for whole in ip.summarize_address_range(shown[0].network_address, shown[-1].broadcast_address) for n in whole.subnets(new_prefix=24)]
    count = {'Two': 2, 'Four': 4, 'Eight': 8}[q['q'].split()[0]]
    whole = list(ip.collapse_addresses(nets))
    need(len(nets) == count and len(whole) == 1 and right == str(whole[0]), f'should be {whole}')
    for o in wrong:
        v = ip.ip_network(o)
        need(not all(n.subnet_of(v) for n in nets) or v.num_addresses > whole[0].num_addresses, f'{o} is right as well')
    first = lambda o: int(ip.ip_network(o).network_address)
    size, start = whole[0].num_addresses, int(whole[0].network_address)
    sentences(wrong, [
        (r'^It covers all 256 networks that start with (\d+\.\d+)\.$', lambda s, o: o == f'{s[1]}.0.0/16' and whole[0].subnet_of(ip.ip_network(o))),
        (r'^It covers twice as many networks', lambda s, o: ip.ip_network(o).num_addresses == 2 * size and whole[0].subnet_of(ip.ip_network(o))),
        (r'^It has the right size, but it covers the (\w+) networks (before|after) these\.$', lambda s, o: WORD[s[1]] == count and ip.ip_network(o).num_addresses == size and first(o) == start + (size if s[2] == 'after' else -size)),
        (r'^That is only the first of the (\w+)\.$', lambda s, o: WORD[s[1]] == count and ip.ip_network(o) == nets[0]),
        (r'^That is only the second of the two\.$', lambda s, o: count == 2 and ip.ip_network(o) == nets[1]),
        (r'^It starts too late: ' + ADDR + r'/24 is missing\.$', lambda s, o: s[1] == str(nets[0].network_address) and not nets[0].subnet_of(ip.ip_network(o)) and nets[-1].subnet_of(ip.ip_network(o))),
        (r'^It ends after ' + ADDR + r'\.$', lambda s, o: s[1] == str(ip.ip_network(o).broadcast_address) and nets[0].subnet_of(ip.ip_network(o)) and not nets[-1].subnet_of(ip.ip_network(o))),
    ])
    m = re.match(r'(\d+) networks take (\d+) (bits?), so the prefix is (\d+) shorter: /24 becomes /(\d+)\. This works because (\d+) is a multiple of (\d+)\.', q['why'])
    need(2 ** int(m[2]) == int(m[1]) == int(m[7]) == count and m[2] == m[4] and (m[2] == '1') == (m[3] == 'bit') and int(m[5]) == whole[0].prefixlen and int(m[6]) == octets(whole[0].network_address)[2] and int(m[6]) % count == 0, 'the explanation')


CLASSES = {'A': (1, 126), 'B': (128, 191), 'C': (192, 223), 'D': (224, 239), 'E': (240, 255)}


def address_class(q, right, wrong):
    n = octets(re.search(ADDR, q['q'])[1])[0]
    is_ = next(c for c, (a, b) in CLASSES.items() if a <= n <= b)
    need(right == f'Class {is_}', f'should be class {is_}')
    sentences(wrong, [(r'^Its first octet goes from (\d+) to (\d+)\.$', lambda s, o: (int(s[1]), int(s[2])) == CLASSES[o[-1]])])


def kind_of(address):
    a = ip.ip_address(address)
    inside = lambda *nets: any(a in ip.ip_network(n) for n in nets)
    if inside('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'): return 'Private'
    if inside('169.254.0.0/16'): return 'Link-local (APIPA)'
    if inside('127.0.0.0/8'): return 'Loopback'
    if a.is_multicast: return 'Multicast'
    return 'Public' if a.is_global else 'something else'


def kind(q, right, wrong):
    is_ = kind_of(re.search(ADDR, q['q'])[1])
    need(right == is_ and is_ not in wrong, f'is {is_}')


def private(q, right, wrong):
    want = {'Which of the following is a private IP address?': 'Private', 'Which of the following IP addresses is globally routable?': 'Public'}[q['q']]
    good = [o for o in [right, *wrong] if kind_of(o) == want]
    need(good == [right], f'{want.lower()} are {good}')


CHECKS = {'limits': limits, 'hosts': hosts, 'fit': fit, 'mask': subnet_mask, 'neighbors': neighbors, 'cut': cut, 'summary': summary, 'class': address_class, 'kind': kind, 'private': private}


def check(q):
    """None, or what is wrong with this question."""
    wrong = dict(q.get('x', []))
    right = q['type'][0] if 'type' in q else q['a']
    try:
        need('type' in q or (len(q['x']) == 3 and len({right, *wrong}) == 4), 'not four different options')
        CHECKS[q['drill']](q, right, wrong)
    except Problem as e:
        return str(e)
    except Exception as e:  # a text this script cannot read is as bad as a wrong one
        return f'cannot be read ({type(e).__name__}: {e})'
    return None


def falsify(q):
    if 'type' in q:
        head, last = q['type'][0].rsplit('.', 1)
        return {**q, 'type': [f'{head}.{(int(last) + 1) % 256}']}
    (other, reason), *rest = q['x']
    return {**q, 'a': other, 'x': [[q['a'], reason], *rest]}


def main():
    numbers = [int(a) for a in sys.argv[1:] if a.isdigit()]
    out = subprocess.run(['node', '--input-type=module', '-e', DUMP % (numbers[0] if numbers else 500)], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    questions = json.loads(out)
    if '--break' in sys.argv:
        missed = [q for q in map(falsify, questions) if check(q) is None]
        print(f'{len(questions) - len(missed)} of {len(questions)} wrong keys caught')
        for q in missed[:5]:
            print(' ', q['drill'], q['seed'], q['q'], q.get('a', q.get('type')))
        return bool(missed)
    found = [(q, p) for q in questions for p in [check(q)] if p]
    print(f'{len(questions)} questions from {len({(q["drill"], q["key"]) for q in questions})} drills, {len(found)} problems')
    for (drill, what), n in Counter((q['drill'], re.sub(r'[\d.,/]+', '#', p)) for q, p in found).most_common(20):
        q, p = next((q, p) for q, p in found if q['drill'] == drill and re.sub(r'[\d.,/]+', '#', p) == what)
        print(f'  {n} x {drill}: {p}\n      {q["q"]}  key: {q.get("a", q.get("type"))}')
    return bool(found)


if __name__ == '__main__':
    sys.exit(main())
