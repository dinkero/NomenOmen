# F5 XC WAAP Configuration for NomenOmen

## What is this?

This document explains the F5 Distributed Cloud (F5 XC) configuration that puts a **Web Application and API Protection (WAAP)** layer in front of NomenOmen — a D&D 5e Virtual Tabletop platform.

In simple terms: instead of users connecting directly to your server, they now connect to F5's global network first. F5 inspects every request for attacks, then forwards clean traffic to your server.

---

## How it works — The Big Picture

```
                        BEFORE
                        ======

    Browser ──── HTTPS ────> 145.239.27.5:3000 (your VM)
                             No protection. Anyone can hit the server directly.


                        AFTER
                        =====

    Browser ──── HTTPS ────> F5 XC Regional Edge
                              │
                              ├── Is this a known attacker IP?      (IP Reputation)
                              ├── Does this look like an attack?    (WAF Signatures)
                              ├── Is this a bot?                    (Bot Detection)
                              ├── Is this a DDoS flood?             (L7 DDoS)
                              ├── Is this a known threat campaign?  (Threat Intel)
                              │
                              ▼
                        ✅ Clean traffic only
                              │
                              ▼
                        145.239.27.5:3000 (your VM)
```

**Key point:** F5 XC does not run on your server. It runs on F5's global edge network. Your server stays exactly where it is, running exactly as it does now. The only change is that DNS points to F5 instead of directly to your IP.

---

## The 4 Configuration Files

The setup is split into 4 JSON files, each representing a separate object in F5 XC. They depend on each other in this order:

```
┌─────────────────────┐
│   Health Check      │  ← Created first. Defines how to check if your server is alive.
│   f5xc-healthcheck  │
└────────┬────────────┘
         │ referenced by
         ▼
┌─────────────────────┐
│   Origin Pool       │  ← Created second. Tells F5 XC where your server lives.
│   f5xc-origin-pool  │
└────────┬────────────┘
         │ referenced by
         ▼
┌─────────────────────────┐
│   App Firewall (WAF)    │  ← Created third. Defines the security policy.
│   f5xc-app-firewall     │
└────────┬────────────────┘
         │ referenced by
         ▼
┌─────────────────────────┐
│   HTTP Load Balancer    │  ← Created last. Ties everything together.
│   httploadbalancer      │     Listens on nomenomen.rapidrage.net:443
└─────────────────────────┘
```

---

## File 1: Health Check (`f5xc-healthcheck.json`)

**Purpose:** F5 XC periodically pokes your server to make sure it's alive and responding.

| Setting             | Value     | What it means                                                        |
| ------------------- | --------- | -------------------------------------------------------------------- |
| Path                | `/health` | Hits your Fastify server's health endpoint                           |
| Expected status     | `200`     | If anything other than 200 comes back, the server is considered down |
| Interval            | `15s`     | Checks every 15 seconds                                              |
| Timeout             | `5s`      | If the server doesn't respond within 5 seconds, that check fails     |
| Unhealthy threshold | `3`       | 3 consecutive failures = server marked DOWN                          |
| Healthy threshold   | `2`       | 2 consecutive successes = server marked UP again                     |

**Why it matters:** If your server crashes or hangs, F5 XC detects it within ~45 seconds (3 checks x 15s interval) and stops sending traffic. When it comes back up, it takes ~30 seconds to be marked healthy again.

---

## File 2: Origin Pool (`f5xc-origin-pool.json`)

**Purpose:** Tells F5 XC the address of your actual server — the "origin" where traffic should be forwarded.

| Setting            | Value                   | What it means                                                                    |
| ------------------ | ----------------------- | -------------------------------------------------------------------------------- |
| Origin IP          | `145.239.27.5`          | Your VM's public IP address                                                      |
| Port               | `3000`                  | Your Fastify server's port                                                       |
| TLS to origin      | **No** (`no_tls`)       | F5 XC connects to your server over plain HTTP (TLS is terminated at the F5 edge) |
| Health check       | `nomenomen-healthcheck` | Uses the health check from File 1                                                |
| Connection timeout | `30s`                   | Max time to establish a TCP connection to your server                            |
| Idle timeout       | `120s`                  | How long to keep an idle connection open before closing it                       |

**Why no TLS to the origin?** Your Fastify server listens on plain HTTP port 3000. F5 XC handles all TLS/HTTPS on the edge. The connection between F5 XC and your server is HTTP. This is standard practice — it's called "TLS offloading." The traffic between F5's edge and your server travels over the internet unencrypted on port 3000, which is why you should also firewall your server to only accept connections from F5 XC IPs (see [Locking Down the Origin](#locking-down-the-origin) below).

### Circuit Breaker

The origin pool includes a circuit breaker to protect your single-server setup:

| Setting              | Value | What it means                                                     |
| -------------------- | ----- | ----------------------------------------------------------------- |
| Max connections      | 1024  | Won't open more than 1024 simultaneous connections to your server |
| Max pending requests | 1024  | Won't queue more than 1024 requests waiting for a connection      |
| Max retries          | 3     | Will retry a failed request up to 3 times before giving up        |

These limits prevent a traffic spike from overwhelming your VM.

---

## File 3: App Firewall / WAF (`f5xc-app-firewall.json`)

**Purpose:** The security brain. Defines what attacks to look for and what to do when they're found.

### Detection

| Feature           | Setting                      | What it does                                                                                              |
| ----------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| Attack signatures | High + Medium + Low accuracy | Matches requests against thousands of known attack patterns (SQL injection, XSS, command injection, etc.) |
| Threat campaigns  | Enabled                      | Detects attacks from active, real-world threat campaigns that F5's threat intel team tracks               |
| Suppression       | Enabled                      | Automatically suppresses signatures that generate too many false positives on your specific traffic       |

### Enforcement

| Setting       | Value        | What it means                                                     |
| ------------- | ------------ | ----------------------------------------------------------------- |
| Mode          | **Blocking** | Malicious requests are **dropped** — they never reach your server |
| Blocking page | Default      | Attackers see F5's standard "request rejected" page               |

If this were set to "Monitoring" instead of "Blocking," attacks would be logged but still forwarded to your server. Blocking is recommended for production.

### Bot Protection

| Bot type        | Action     | Example                                                   |
| --------------- | ---------- | --------------------------------------------------------- |
| Malicious bots  | **Block**  | Credential stuffers, vulnerability scanners, scraper bots |
| Suspicious bots | **Report** | Unknown bots that don't clearly identify themselves       |
| Good bots       | **Report** | Googlebot, Bingbot — logged but allowed through           |

"Report" means the bot is allowed through but a security event is logged so you can review it.

---

## File 4: HTTP Load Balancer (`httploadbalancer.json`)

**Purpose:** The main object that ties everything together. This is what actually listens for incoming connections on `nomenomen.rapidrage.net`.

### Basic Settings

| Setting               | Value                         | What it means                                                                   |
| --------------------- | ----------------------------- | ------------------------------------------------------------------------------- |
| Domain                | `nomenomen.rapidrage.net`     | The hostname this LB responds to                                                |
| Port                  | `443` (HTTPS)                 | Standard HTTPS port                                                             |
| TLS certificate       | **Auto-Cert** (Let's Encrypt) | F5 XC automatically provisions and renews a Let's Encrypt certificate           |
| HTTP → HTTPS redirect | **Yes**                       | Anyone hitting `http://` is automatically redirected to `https://`              |
| HSTS                  | **Yes**                       | Tells browsers to always use HTTPS for this domain (prevents downgrade attacks) |
| Advertise             | **Public Default VIP**        | F5 XC assigns a public IP from its global anycast network                       |

### How Traffic is Routed

The LB has two routing paths:

#### 1. Default Route (everything except `/socket.io/`)

All normal traffic — page loads, API calls (`/api/v1/*`), static assets — goes through the default route:

```
Browser → F5 XC → WAF inspection → nomenomen-origin-pool → 145.239.27.5:3000
```

This covers:

- Loading the React SPA (HTML, JS, CSS)
- All API calls (`/api/v1/auth/*`, `/api/v1/campaigns/*`, `/api/v1/characters/*`, etc.)
- Static file serving (images, favicons)

#### 2. WebSocket Route (`/socket.io/`)

Socket.IO traffic gets a **special route** with WebSocket support enabled:

```
Browser → F5 XC → WebSocket upgrade allowed → nomenomen-origin-pool → 145.239.27.5:3000
```

| Setting      | Value                  | Why                                                                                            |
| ------------ | ---------------------- | ---------------------------------------------------------------------------------------------- |
| Path prefix  | `/socket.io/`          | Matches all Socket.IO traffic                                                                  |
| WebSocket    | **Enabled**            | Without this, F5 XC would reject the HTTP→WebSocket upgrade and real-time features would break |
| Idle timeout | `3,600,000ms` (1 hour) | D&D sessions last hours. Default 60s timeout would disconnect players during gameplay          |

**This is critical.** NomenOmen uses Socket.IO for:

- Real-time dice rolling (synchronized 3D dice across all players)
- Initiative tracking and combat management
- Map token movement and fog-of-war updates
- Player presence (who's online)
- Chat messages

Without this WebSocket route, the app would fall back to HTTP long-polling, which is slower and unreliable through a WAF.

### WAF Exclusion Rules

Two paths are excluded from WAF inspection to prevent false positives:

#### 1. `/socket.io/` — Socket.IO Transport

Socket.IO's long-polling fallback sends base64-encoded binary frames in HTTP request bodies. These encoded payloads often trigger WAF signatures for "data exfiltration" or "encoded attacks" because they look suspicious to pattern matching — but they're completely legitimate application data.

#### 2. `/api/v1/characters/` — Character API

D&D character sheets contain text that regularly triggers WAF attack signatures:

- Spell descriptions mention "fireball," "poison," "paralyze," "kill"
- Weapon names include "Greatsword," "Longbow," "Dagger"
- Feature descriptions reference "attack rolls," "damage," "death saving throws"
- Character import (PDF parsing) sends large JSON blobs with all of the above

Without this exclusion, creating or updating characters would frequently get blocked by the WAF.

### Security Features

| Feature             | Status                                | What it does                                                                                                                                                                        |
| ------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App Firewall (WAF)  | **Enabled** → `nomenomen-waap-policy` | See File 3 above                                                                                                                                                                    |
| IP Reputation       | **Enabled**                           | Blocks requests from IPs in F5's global threat intelligence database (botnets, scanners, DoS sources, spam, phishing). Category granularity is managed at the service policy level. |
| Threat Mesh         | **Enabled**                           | Shares threat intelligence across all F5 XC customers — if an IP attacks another F5 XC customer, it gets flagged for yours too                                                      |
| L7 DDoS Protection  | **Enabled** (blocking mode)           | Detects application-layer flood attacks and blocks them                                                                                                                             |
| Bot Defense         | Disabled                              | Advanced bot mitigation that injects JavaScript challenges. Disabled because it can interfere with SPA routing and WebSocket connections. Can be enabled later with tuning.         |
| API Discovery       | Disabled                              | Auto-discovers API endpoints by analyzing traffic. Not needed for a known app.                                                                                                      |
| Client-Side Defense | Disabled                              | Protects against Magecart-style attacks (skimming). Not relevant for a D&D app.                                                                                                     |
| Malware Protection  | Disabled                              | Scans file uploads for malware. Could be enabled if you add file upload features.                                                                                                   |

### Lists for Future Use

These are empty arrays in the config, ready for you to populate when needed:

| Field                   | Purpose                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| `blocked_clients`       | Manually block specific IPs or CIDR ranges                            |
| `trusted_clients`       | Whitelist IPs that should bypass WAF (e.g., your home IP for testing) |
| `ddos_mitigation_rules` | Custom per-path DDoS thresholds                                       |
| `data_guard_rules`      | Mask sensitive data (credit card numbers, SSNs) in responses          |
| `protected_cookies`     | Protect specific cookies from tampering                               |

---

## Tenant and Namespace

Every object in F5 XC belongs to a **tenant** (your organization) and a **namespace** (your project/environment).

| Field     | Value                  | Meaning                                      |
| --------- | ---------------------- | -------------------------------------------- |
| Tenant    | `f5-emea-ent-bceuutam` | Your F5 XC organization (F5 EMEA Enterprise) |
| Namespace | `a-dorosz`             | Your personal namespace within that tenant   |

All 4 config files reference these values so they can find each other (e.g., the LB references the origin pool by tenant + namespace + name).

---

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

## Locking Down the Origin

After F5 XC is live, your server's port 3000 should **only accept connections from F5 XC**, not from the open internet. Otherwise, attackers can bypass the WAF by connecting directly to `145.239.27.5:3000`.

On your VM, add a firewall rule:

```bash
# Only allow F5 XC egress IPs to reach port 3000
# Find the exact IP ranges in F5 XC Console:
#   Multi-Cloud App Connect → Overview → DNS Information
#
# Example using nftables:
nft add rule inet filter input tcp dport 3000 ip saddr { F5_XC_EGRESS_RANGES } accept
nft add rule inet filter input tcp dport 3000 drop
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
