# Network debugging: go layer by layer, stop at the first failure
Base: `.agents/shared/debugging-method.md`.
1. **DNS**: `dig +short host`, `dig @8.8.8.8 host`, `dig +trace`; compare resolvers, check TTL and recent record changes; wrong IP, NXDOMAIN, stale cache, IPv6 AAAA answered but unreachable.
2. **Reachability**: `ping` (ICMP may be blocked), `traceroute/mtr` for path loss and latency; route tables, NACLs, security groups, host firewall (iptables/ufw), NAT.
3. **Port/TCP**: `nc -vz host port`, `ss -tlnp` on server (is it listening, on 0.0.0.0 vs 127.0.0.1?), SYN timeout = filtered/dropped, refused = nothing listening, reset = something actively rejecting.
4. **TLS**: `openssl s_client -connect host:443 -servername host`, check chain, SAN, expiry, protocol/cipher, SNI mismatch, clock skew, intermediate missing, mTLS client cert.
5. **HTTP**: `curl -v --http1.1/--http2`, `-w` timing (namelookup, connect, appconnect, starttransfer, total), headers via proxies (Host, X-Forwarded-*), redirects loops, 502 (bad upstream), 503 (no healthy), 504 (upstream timeout), 421/SNI issues.
6. **Packet capture** when logs disagree: `tcpdump -i any -nn host X and port Y -w cap.pcap`, analyze in Wireshark: retransmits, resets, zero window, handshake failure, MTU blackhole (large packets stall).
## Failure classes
- Intermittent timeouts: idle-timeout mismatch (LB closes idle connections before app keepalive), conntrack/NAT table exhaustion, ephemeral port exhaustion, one unhealthy backend, DNS TTL flapping.
- Works by IP not by name: DNS/SNI/Host header. Works internally, not externally: SG/NACL, public IP/route, LB listener.
- Slow only for some users: geography, no CDN, IPv6 fallback delay, ISP path, large TLS handshake count.
- Browser CORS error: actually preflight blocked/redirected, missing headers on error responses, proxy stripping; verify with curl OPTIONS.
- Websocket drops: proxy/LB idle timeout, missing Upgrade headers, sticky session needed.
- Kubernetes: Service selector/ports, endpoints empty, CoreDNS, NetworkPolicy, ingress class, kube-proxy.
- MTU: VPN/tunnel with smaller MTU, PMTUD blocked; symptom: small requests work, large hang.
Close: Layer where it fails / Evidence (command output) / Root cause / Fix / Monitor or synthetic check added.
