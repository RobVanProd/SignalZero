#!/usr/bin/env bash
# Reference lab for the campaign's server consoles: the part of the city network that CORE-SRV sees, built from Linux
# network namespaces, with the game's own BIND zone and configuration files loaded by a real named, and nginx as the
# clinic application. Every command below runs with the real Ubuntu 24.04 tools; the transcripts go to out/.
#
#   core 10.42.10.10 (named) ─┐
#   clinic 10.42.10.20 (nginx)┴─ br ── 10.42.10.1 rtr 198.51.100.2 ── 198.51.100.1 isp 203.0.113.1 ── .20 backup, .53 DNS
#
# Inside the core namespace /etc/bind and /etc/dhcp hold the game's files; the host's own are not touched.
#
# Run as root (about 30 s):  sudo ./server-tools.sh
# Needs: iproute2 iputils-ping iputils-tracepath traceroute bind9 bind9-dnsutils isc-dhcp-server nginx-light curl openssl node
# tests/unit/tools-conformance.test.js replays the transcripts in the simulator and compares them line by line.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/out"; rm -rf "$OUT"; mkdir -p "$OUT"
W="$(mktemp -d)"; chmod 755 "$W"
NS="core clinic rtr isp far"
N() { ip netns exec "sz-$1" "${@:2}"; }
cleanup() { for n in $NS; do for p in $(ip netns pids "sz-$n" 2>/dev/null); do kill "$p" 2>/dev/null; done; done; sleep 0.3; for n in $NS; do ip netns del "sz-$n" 2>/dev/null; done; rm -rf /etc/netns/sz-core; }
trap 'cleanup; rm -rf "$W"' EXIT
cleanup
for n in $NS; do ip netns add "sz-$n"; N $n sysctl -qw net.ipv6.conf.all.disable_ipv6=1 net.ipv6.conf.default.disable_ipv6=1 2>/dev/null; N $n sysctl -qw net.ipv4.icmp_ratelimit=0; N $n ip link set lo up; done

# link <ns> <if> <addr/len> <ns> <if> <addr/len>
link() { ip link add szt0 type veth peer name szt1; ip link set szt0 netns "sz-$1"; ip link set szt1 netns "sz-$4"; N $1 ip link set szt0 name $2; N $4 ip link set szt1 name $5; N $1 ip link set $2 up; N $4 ip link set $5 up; [ "$3" = - ] || N $1 ip addr add $3 brd + dev $2; [ "$6" = - ] || N $4 ip addr add $6 brd + dev $5; }
link core eth0 10.42.10.10/24 rtr p1 -
link clinic eth0 10.42.10.20/24 rtr p2 -
N rtr ip link add br0 type bridge; N rtr ip link set p1 master br0; N rtr ip link set p2 master br0; N rtr ip addr add 10.42.10.1/24 dev br0; N rtr ip link set br0 up
link rtr wan 198.51.100.2/30 isp wan 198.51.100.1/30
link isp lan 203.0.113.1/24 far eth0 203.0.113.20/24
N far ip addr add 203.0.113.53/24 dev eth0
for n in rtr isp; do N $n sysctl -qw net.ipv4.ip_forward=1; done
N core ip route add default via 10.42.10.1 proto static; N clinic ip route add default via 10.42.10.1; N rtr ip route add default via 198.51.100.1; N isp ip route add 10.42.0.0/16 via 198.51.100.2; N far ip route add default via 203.0.113.1

# the game's files; only the working directory changes, and DNSSEC validation is off because the lab has no signed root
node "$HERE/game-files.mjs" "$W"
E=/etc/netns/sz-core; mkdir -p $E/bind $E/dhcp
cp "$W"/named.conf.* "$W"/db.ops.example $E/bind/; cp "$W/dhcp/good" $E/dhcp/dhcpd.conf
sed -i -e "s|/var/cache/bind|$W|" -e 's/dnssec-validation auto/dnssec-validation no/' $E/bind/named.conf.options
printf 'include "/etc/bind/named.conf.options";\ninclude "/etc/bind/named.conf.local";\n' > $E/bind/named.conf
rndc-confgen -a -c $E/bind/rndc.key > /dev/null 2>&1
printf 'nameserver 10.42.10.10\nsearch ops.example\n' > $E/resolv.conf
N core named -g -c /etc/bind/named.conf -u root > "$W/named.log" 2>&1 &
N far node "$HERE/public-dns.mjs" &
# a certificate authority, and the certificate the clinic application uses
( cd "$W"; openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -subj '/CN=Lab CA' -days 2; openssl req -newkey rsa:2048 -nodes -keyout c.key -out c.csr -subj '/CN=clinic.ops.example'; printf 'subjectAltName=DNS:clinic.ops.example' > san; openssl x509 -req -in c.csr -CA ca.pem -CAkey ca.key -CAcreateserial -out c.pem -days 2 -extfile san ) > /dev/null 2>&1
cat > "$W/nginx.conf" <<CONF
daemon off; pid $W/nginx.pid; error_log $W/nginx.log; events { }
http { access_log off; default_type text/html;
  server { listen 443 ssl; listen 80; ssl_certificate $W/c.pem; ssl_certificate_key $W/c.key;
    location = /health { default_type application/json; return 200 '{"service":"clinic-records","state":"healthy","db":"ok"}'; }
    location = / { return 200 '<html><title>Clinic Records</title></html>'; }
    location = /old { return 503 '<html><title>503</title>This server was decommissioned on 2026-10-01. Records moved.</html>'; } } }
CONF
N clinic nginx -c "$W/nginx.conf" &
# an open port that is no web server: the greeting an SSH server sends as soon as someone connects
N clinic node -e 'require("net").createServer(c => { c.on("error", () => {}); c.write("SSH-2.0-OpenSSH_9.6p1 Ubuntu-3ubuntu13.5\r\n"); c.once("data", () => c.end()); }).listen(22)' &
sleep 1.5

run() { local f="$1"; shift; { printf '$ %s\n' "$*"; ip netns exec sz-core env -i PATH="$PATH" HOME=/root LANG=C.UTF-8 CURL_CA_BUNDLE="$W/ca.pem" timeout 12 bash -c "$*" 2>&1 < /dev/null; printf '\n[exit %s]\n' "$?"; } >> "$OUT/$f.txt"; }
# the same on a terminal: some programs print less there, and in another order
tty() { local f="$1"; shift; { printf '$ %s\n' "$*"; ip netns exec sz-core env -i PATH="$PATH" HOME=/root LANG=C.UTF-8 TERM=dumb CURL_CA_BUNDLE="$W/ca.pem" script -qec "$*" /dev/null < /dev/null | tr -d '\r'; printf '\n[exit %s]\n' "${PIPESTATUS[0]}"; } >> "$OUT/$f.txt"; }
{ uname -r | sed 's/-.*//;s/^/Linux /'; ping -V | head -1; traceroute -V 2>&1 | head -1; dig -v 2>&1; curl -V | head -1 | cut -d' ' -f1-2; ip -V; nginx -v 2>&1; named -v; dhcpd --version 2>&1; } > "$OUT/00-versions.txt"

( while read -r c; do run dig "$c"; done <<'LIST'
dig clinic.ops.example
dig clinic
dig +search clinic
dig nope.ops.example
dig ops.example
dig ops.example NS
dig ops.example SOA
dig ops.example MX
dig -t aaaa clinic.ops.example
dig @10.42.10.10 clinic.ops.example
dig @203.0.113.53 backup.example.net +noall +answer
dig backup.example.net +noall +question +answer
dig www.nosuch.example +noall +comments
dig +short clinic.ops.example
dig +short nope.ops.example
dig +short ops.example SOA
dig +noall +answer clinic.ops.example nvr.ops.example
dig +nocmd +nostats edge-rtr.ops.example
dig +noall +stats clinic.ops.example
dig -x 10.42.10.20
dig -x 203.0.113.20 +noall +comments +authority
dig -x 10.42.10
dig 10.42.10.20 +noall +comments +question
dig @nosuch clinic.ops.example
dig @10.42.10.1 clinic.ops.example
dig @10.42.10.1 +short clinic.ops.example
dig +foo clinic.ops.example
dig -Z clinic.ops.example
dig -t bogus clinic.ops.example +noall +answer
dig CLINIC.ops.example +noall +question +answer
dig clinic.ops.example nvr.ops.example
dig clinic.ops.example +short nvr.ops.example
dig +short clinic.ops.example A ops.example NS
dig nope.ops.example clinic.ops.example +noall +comments
LIST
) &
( while read -r c; do run nslookup "$c"; done <<'LIST'
nslookup clinic
nslookup clinic.ops.example
nslookup clinic.ops.example 10.42.10.10
nslookup clinic.
nslookup nope
nslookup nope.ops.example
nslookup www.nosuch.example
nslookup backup.example.net
nslookup backup.example.net 203.0.113.53
nslookup 10.42.10.20
nslookup 203.0.113.20
nslookup 300.1.1.1
nslookup -type=ns ops.example
nslookup -type=soa ops.example
nslookup -type=mx ops.example
nslookup -type=any ops.example
nslookup -type=aaaa clinic.ops.example
nslookup -type=ptr 10.42.10.20
nslookup -type=a 10.42.10.20
nslookup -type=ptr clinic
nslookup -type=bogus clinic
nslookup -x clinic
nslookup clinic nosuch
nslookup clinic 10.42.10.1
LIST
) &
( while read -r c; do run ping "$c"; done <<'LIST'
ping -c 2 clinic
ping -c 1 clinic.ops.example
ping -c 1 10.42.10.20
ping -c 1 203.0.113.20
ping -c 1 10.42.10.10
ping -c 1 127.0.0.1
ping -c 1 localhost
ping -q -c 2 clinic
ping -c 1 -t 1 203.0.113.20
ping -c 1 -t 2 203.0.113.20
ping -c 1 -s 1472 -M do clinic
ping -c 2 -s 1473 -M do clinic
ping -c 1 -s 2000 clinic
ping -c 1 -I eth0 clinic
ping -c 1 -I eth9 clinic
ping -c 1 -I 10.42.10.10 clinic
ping -c 1 -I 1.2.3.4 clinic
ping -c 0 clinic
ping -c abc clinic
ping -c 1 -t 0 clinic
ping -c 1 -t 300 clinic
ping -c 1 -M nope clinic
ping -c 1 nosuch
ping -c 1 300.1.1.1
ping
ping -c 1 10.42.10.255
LIST
run ping "ping -c 4 10.42.10.77"
) &
( while read -r c; do run trace "$c"; done <<'LIST'
traceroute 203.0.113.20
traceroute -n 203.0.113.20
traceroute -n -q 1 203.0.113.20
traceroute -n -m 1 203.0.113.20
traceroute -n -m 2 203.0.113.20
traceroute -n -I 203.0.113.20
traceroute -n -T -p 80 10.42.10.20
traceroute clinic
traceroute -n 203.0.113.20 100
traceroute -Z clinic
traceroute --nope clinic
traceroute -m 300 clinic
traceroute -q 11 clinic
traceroute -m abc clinic
traceroute -m
traceroute -n
traceroute nosuch
tracepath -n 203.0.113.20
tracepath -n clinic
tracepath -n -m 1 203.0.113.20
tracepath nosuch
LIST
run trace "traceroute -n 10.42.10.77"
run trace "tracepath -n 10.42.10.77"
) &
( while read -r c; do run curl "$c"; done <<'LIST'
curl -s https://clinic.ops.example/health
curl -sS -i https://clinic.ops.example/health
curl -sS -I https://clinic.ops.example/health
curl -sS https://10.42.10.20/health
curl -k -sS https://10.42.10.20/health
curl -s -o /dev/null -w '%{http_code}\n' https://clinic.ops.example/health
curl -s -o /dev/null -w '%{http_code} %{remote_ip} %{content_type}\n' https://clinic.ops.example/health
curl -s -w '%{http_code}\n' https://clinic.ops.example/health
curl -s -o /dev/null -w '%{http_code}\n' http://clinic.ops.example:81/
curl -sS http://clinic.ops.example:81/
curl -s http://clinic.ops.example:81/
curl -sS -m 2 http://203.0.113.99/
curl -sS http://nosuch.ops.example/
curl -sS http://nosuch/
curl -sS http://300.1.1.1/
curl -sS http://localhost/
curl --nope http://clinic/
curl -m
curl
curl -sS -m abc http://clinic/
curl -sS foo://clinic/
curl -sS http://clinic:99999/
curl -fsS https://clinic.ops.example/nothing
curl -fs https://clinic.ops.example/nothing
curl -sS http://clinic.ops.example:22/
curl -s http://clinic.ops.example:22/
curl -sS https://clinic.ops.example:22/
LIST
tty curl "curl -sS -v http://clinic.ops.example/health"
tty curl "curl -sS -v http://clinic/"
tty curl "curl -v -sS http://clinic.ops.example:81/"
tty curl "curl -v -sS http://clinic.ops.example:22/"
) &
( while read -r c; do run ip "$c"; done <<'LIST'
ip -br -4 a
ip -4 addr show dev eth0
ip -br link show dev eth0
ip -4 a s eth0
ip a show dev nope
ip a -4
ip foo
ip -z a
ip r
ip r s
ip route get 203.0.113.20
ip r g 10.42.10.20
ip a xyz
LIST
) &
( cd "$W/zone"; for f in *; do { printf '$ named-checkzone ops.example %s\n' "$f"; named-checkzone ops.example "$f" 2>&1; printf '[exit %s]\n' "$?"; } >> "$OUT/named-checkzone.txt"; done ) &
( cd "$W/dhcp"; for f in *; do { printf '$ dhcpd -t -cf %s\n' "$f"; dhcpd -t -cf "$f" -lf /dev/null 2>&1; printf '[exit %s]\n' "$?"; } >> "$OUT/dhcpd-t.txt"; done ) &
for j in $(jobs -p | tail -8); do wait "$j"; done

# Zone reloads, one after the other: what the command says and what named writes to its log. Left out of the log: the
# time stamps, and about 100 lines per reload on the server's own empty zones.
at=$(wc -l < "$W/named.log")
reload() { # <zone file or -> <command>
  [ "$1" = - ] || { cp "$W/zone/$1" $E/bind/db.ops.example; printf '[zone %s]\n' "$1" >> "$OUT/rndc.txt"; }
  run rndc "$2"; sleep 0.5
  { printf '$ (named log)\n'; tail -n +$((at + 1)) "$W/named.log" | cut -c26- | grep -vE 'automatic empty zone|max-cache-size|port range|GeoIP'; printf '\n[exit 0]\n'; } >> "$OUT/rndc.txt"
  at=$(wc -l < "$W/named.log")
}
reload - 'rndc reload'
reload same-serial 'rndc reload'
reload bad-address 'rndc reload'
reload underscore-name 'named-checkzone ops.example /etc/bind/db.ops.example'
reload - 'named-checkconf -z'
reload - 'rndc reload ops.example'
reload no-final-dot 'named-checkconf -z'
reload m03-start 'rndc reload'
reload good 'rndc reload ops.example'
reload - 'named-checkconf -z'
reload - 'named-checkconf'
reload - 'rndc reload nosuch'
reload - 'rndc nope'
reload - 'rndc flush'
reload - 'rndc reconfig'
# where the lab ran is nobody's business
sed -i "s|$W|/var/cache/bind|g" "$OUT"/*.txt
