## Deployment Steps (Summary)

### In F5 XC Console

Create objects in this order (each one depends on the previous):

1. **Health Check** — paste `f5xc-healthcheck.json`
2. **Origin Pool** — paste `f5xc-origin-pool.json`
3. **App Firewall** — paste `f5xc-app-firewall.json`
4. **HTTP Load Balancer** — paste `httploadbalancer.json`

### DNS Change

After the LB is created, F5 XC gives you a CNAME target (something like `ves-io-xxxxx.ac.vh.ves.io`).

Update DNS for `nomenomen.rapidrage.net`:

```
BEFORE:  A record    →  145.239.27.5
AFTER:   CNAME record →  ves-io-xxxxx.ac.vh.ves.io
```

### Certificate

F5 XC auto-provisions a Let's Encrypt certificate once DNS points to it. Takes 5–15 minutes. You'll see the state change from `PreDomainChallengePending` → `CertificateIssued` in the console.

For the Let's Encrypt challenge to work, F5 XC creates a DNS challenge record:

```
_acme-challenge.nomenomen.rapidrage.net  CNAME  →  <value>.autocerts.ves.volterra.io
```

You may need to add this CNAME manually at your DNS provider if auto-delegation isn't configured.

---

## Architecture

```
Client → F5 XC (TLS termination, WAF, Let's Encrypt cert)
       → HTTPS:443 → nginx LB (self-signed cert, 145.239.27.5)
       → HTTP → Node.js (Fastify)
```

F5 XC connects to the origin over **HTTPS on port 443** with `skip_server_verification` (accepts self-signed certs from nginx).

F5 XC injects `X-Forwarded-For` and `X-Real-IP` headers with the real client IP via `more_option.request_headers_to_add`.

---

## Locking Down the Origin

After F5 XC is live, your server's port 443 should **only accept connections from F5 XC**, not from the open internet. Otherwise, attackers can bypass the WAF by connecting directly to `145.239.27.5:443`.

On your VM, add a firewall rule:

```bash
# Only allow F5 XC egress IPs to reach port 443
# Find the exact IP ranges in F5 XC Console:
#   Multi-Cloud App Connect → Overview → DNS Information
#
# Example using nftables:
nft add rule inet filter input tcp dport 443 ip saddr { F5_XC_EGRESS_RANGES } accept
nft add rule inet filter input tcp dport 443 drop
```

**Do NOT block other ports** — SSH, PostgreSQL (5432), Redis (6379) are not exposed through F5 XC and should remain managed by your existing firewall rules.

---

## Verification After Deployment

```bash
# 1. DNS should resolve to F5 XC (not 145.239.27.5 anymore)
nslookup nomenomen.rapidrage.net

# 2. HTTPS should work with a valid certificate
curl -I https://nomenomen.rapidrage.net

# 3. HTTP should redirect to HTTPS
curl -I http://nomenomen.rapidrage.net
# Expected: 301 → https://nomenomen.rapidrage.net

# 4. Health endpoint should respond through the LB
curl https://nomenomen.rapidrage.net/health

# 5. WebSocket upgrade should succeed (Socket.IO)
curl -i -N \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  "https://nomenomen.rapidrage.net/socket.io/?EIO=4&transport=websocket"
# Expected: 101 Switching Protocols
```

---

## Monitoring

In the F5 XC Console after deployment:

| Where to look                                            | What you'll see                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| **HTTP Load Balancers → nomenomen-https-lb → Dashboard** | Traffic volume, latency, error rates                            |
| **HTTP Load Balancers → nomenomen-https-lb → Requests**  | Individual request logs with WAF verdicts                       |
| **Security → App Firewall → Security Events**            | Blocked attacks with details (signature ID, source IP, payload) |
| **HTTP Load Balancers → nomenomen-https-lb → Health**    | Origin pool health status (UP/DOWN)                             |

### Common False Positive Scenario

If players report that certain actions are blocked (e.g., saving a character, casting a spell), check Security Events for a WAF block on that API path. The fix is to add another WAF exclusion rule for that specific path, similar to the existing `/api/v1/characters/` exclusion.

---

## What F5 XC Does NOT Protect

| Not covered                            | Why                          | What to use instead            |
| -------------------------------------- | ---------------------------- | ------------------------------ |
| SSH (port 22)                          | Not HTTP traffic             | OS firewall / fail2ban         |
| PostgreSQL (port 5432)                 | Not HTTP traffic             | OS firewall, bind to localhost |
| Redis (port 6379)                      | Not HTTP traffic             | OS firewall, bind to localhost |
| Direct IP access (`145.239.27.5:3000`) | Bypasses F5 XC               | Firewall rule (see above)      |
| Other domains on the same IP           | Each domain needs its own LB | Create additional LB configs   |

F5 XC WAAP is an **application-layer (L7) protection for HTTP/HTTPS traffic** on a specific domain. It is not a network firewall or host-based security tool.
