# Sentinella DRM — Architecture Review, Diagrams, Schemas & Project Structure

## 1. Architecture Review: Is the Current Design Solid?

Your core stack (**Java 17 + Spring Boot + X.509 + HMAC-SHA256 + Nonce + Redis + Cassandra + Real-time Dashboard**) is a strong foundation for high-throughput security. However, to make it **production-grade and low-latency under heavy load**, there are **6 critical gaps** in the current draft that you should address before coding:

> [!IMPORTANT]
> **Summary Verdict:** The core primitives are right, but **filter ordering**, **non-blocking I/O**, **dashboard telemetry decoupling**, and **Cassandra partition design** will determine whether the system survives high-QPS traffic or bottlenecks.

| Area | Current Draft | Production Gap / Risk | Recommended Fix |
| :--- | :--- | :--- | :--- |
| **Concurrency Model** | Java 17 + Spring Boot (default Tomcat) | Blocking thread-per-request stalls during Redis/Cassandra/crypto bursts. | Use **Spring WebFlux (Netty)** with reactive Lettuce/Cassandra drivers, or **Spring MVC + Java 21 Virtual Threads** (if runtime upgrade is allowed). |
| **Replay Protection** | One-time nonces only | Without a strict timestamp window, Redis must store nonces forever—or attackers can replay old requests after TTL expires. | Require signed **`X-Timestamp` (±30s window)** + **`X-Nonce`**. Reject stale timestamps *before* hitting Redis; store nonces atomically with `SET NX EX 60`. |
| **X.509 Validation** | Per-request cert check in Spring filter | Live OCSP/CRL network lookups per request destroy latency. | Terminate **mTLS at Envoy/NGINX/API Gateway**, pass verified cert fingerprint/serial via trusted internal headers, and sync CRL/revocation lists into **Redis** asynchronously. |
| **Filter Execution Order** | Unspecified | Running heavy crypto (HMAC / X.509 parsing) before rate limiting lets DDoS traffic exhaust CPU. | Enforce **cheap-to-expensive** order: `Rate Limit -> Timestamp -> Revocation/mTLS -> Nonce (Redis) -> HMAC-SHA256`. |
| **Real-Time Dashboard** | Frontend tracking live requests/threats | Querying Cassandra directly for live dashboards causes expensive scatter-gather scans. | Emit security/license events asynchronously to **Kafka / Redpanda**, push live alerts over **WebSocket/SSE**, and store time-series aggregates for fast queries. |
| **Key Management** | Not specified | Hardcoding HMAC secrets or DRM root CAs in config/DB is a critical security flaw. | Use **HSM / AWS KMS / HashiCorp Vault** for root CA keys, content encryption keys (CEKs), and per-device HKDF key derivation. |

---

## 2. System Architecture Diagram

*(Compatible with Mermaid, and easily portable to Eraser.io / Draw.io)*

```mermaid
flowchart TB
    subgraph Clients["Client Devices (iOS / macOS / Web / TV)"]
        APP["Client App + Secure Enclave / FairPlay"]
    end

    subgraph Edge["Edge & API Gateway Layer"]
        GW["Envoy / NGINX Gateway<br/>(mTLS Termination + TLS 1.3)"]
    end

    subgraph Backend["Sentinella DRM Core (Java 17 + Spring Boot)"]
        F1["1. RateLimitFilter (Redis)"]
        F2["2. TimestampFilter (±30s)"]
        F3["3. CertRevocationFilter"]
        F4["4. NonceReplayFilter (Redis SET NX)"]
        F5["5. HmacAuthFilter (SHA-256)"]
        CTRL["DRM License & Session Controller"]
        KMS["Vault / HSM / FairPlay KSM"]
    end

    subgraph FastStore["Low-Latency Store"]
        REDIS[("Redis Cluster<br/>Nonces, Rate Limits,<br/>Token Cache, CRL Set")]
    end

    subgraph DurableStore["High-Throughput Storage"]
        CASS[("Apache Cassandra<br/>Sessions, Device Registry,<br/>Audit Records")]
    end

    subgraph Telemetry["Real-Time Monitoring Pipeline"]
        KAFKA["Kafka / Redpanda<br/>(Security & Threat Events)"]
        WS["Telemetry Aggregator<br/>(WebSocket / SSE Server)"]
        DASH["Monitoring Dashboard<br/>(React / Next.js)"]
    end

    APP -->|"HTTPS + mTLS + HMAC + Nonce"| GW
    GW -->|"Verified Cert Headers"| F1
    F1 --> F2 --> F3 --> F4 --> F5 --> CTRL
    F1 -.->|"Token Bucket"| REDIS
    F3 -.->|"Check Revoked Serials"| REDIS
    F4 -.->|"SET NX EX 60"| REDIS
    CTRL <-->|"Session & Token Cache"| REDIS
    CTRL <-->|"Persist Sessions & Device State"| CASS
    CTRL <-->|"Sign / Unwrap Keys"| KMS
    F5 -.->|"Auth Failure / Threat Event"| KAFKA
    CTRL -.->|"License / Session Event"| KAFKA
    KAFKA --> WS --> DASH
```

---

## 3. Security Filter Chain & Request Flow

Every request must pass through filters ordered from **lowest CPU/I/O cost to highest** so malicious traffic fails in `< 1 ms`:

```mermaid
sequenceDiagram
    autonumber
    participant D as Device (Client)
    participant G as API Gateway (mTLS)
    participant F as Spring Security Filter Chain
    participant R as Redis Cluster
    participant C as Cassandra
    participant K as Telemetry (Kafka)

    D->>G: POST /v1/drm/license (mTLS Cert + X-Timestamp + X-Nonce + X-Signature)
    G->>G: Verify TLS & X.509 Chain against Root/Intermediate CA
    G->>F: Forward request + X-Client-Cert-Serial & Fingerprint
    F->>R: 1. Rate Limit Check (Lua Token Bucket)
    alt Limit Exceeded
        R-->>F: 429 Too Many Requests
        F-->>K: Emit RATE_LIMIT_BREACH
        F-->>D: 429 Rejected
    end
    F->>F: 2. Validate |now - X-Timestamp| <= 30s
    F->>R: 3. SISMEMBER crl:revoked <serial>
    F->>R: 4. SET nonce:{deviceId}:{nonce} 1 EX 60 NX
    alt Nonce Already Exists (Replay Attack)
        R-->>F: nil (0)
        F-->>K: Emit REPLAY_ATTACK_DETECTED
        F-->>D: 401 Replay Detected
    end
    F->>F: 5. Constant-time HMAC-SHA256 verification
    F->>R: 6. Check cached session/token
    opt Cache Miss
        F->>C: Read device_registry / drm_sessions
    end
    F-->>K: Emit LICENSE_ISSUED (Async)
    F-->>D: 200 OK (Encrypted License / Session Token)
```

---

## 4. Database Schemas

### A. Apache Cassandra (CQL) — Query-Driven Design

> [!TIP]
> Cassandra partitions must stay bounded (`< 100 MB` per partition). Always include a **time bucket** (e.g., `bucket_month` or `bucket_day`) in partition keys for high-volume event and session tables.

```sql
CREATE KEYSPACE IF NOT EXISTS sentinella_drm
WITH replication = {
  'class': 'NetworkTopologyStrategy',
  'datacenter1': 3
};

USE sentinella_drm;

-- 1. Registered Devices & X.509 Certificate Metadata
CREATE TABLE device_registry (
    device_id          text PRIMARY KEY,
    platform           text,          -- 'IOS', 'MACOS', 'TVOS', 'WEB', 'ANDROID'
    cert_serial        text,
    cert_fingerprint   text,          -- SHA-256 of X.509 DER
    hmac_key_id        text,          -- Reference to Vault/KMS wrapped key (never store raw secret!)
    status             text,          -- 'ACTIVE', 'SUSPENDED', 'REVOKED'
    attestation_level  text,          -- 'SECURE_ENCLAVE', 'APP_ATTEST', 'SOFTWARE'
    registered_at      timestamp,
    last_seen_at       timestamp
);

CREATE INDEX idx_device_cert_serial ON device_registry (cert_serial);

-- 2. Active & Historical DRM Sessions (Time-bucketed per device)
CREATE TABLE drm_sessions_by_device (
    device_id          text,
    bucket_month       text,          -- e.g., '2026-12'
    created_at         timestamp,
    session_id         uuid,
    content_id         text,
    token_hash         text,
    ip_address         inet,
    expires_at         timestamp,
    status             text,          -- 'ACTIVE', 'EXPIRED', 'REVOKED'
    PRIMARY KEY ((device_id, bucket_month), created_at, session_id)
) WITH CLUSTERING ORDER BY (created_at DESC, session_id ASC)
  AND default_time_to_live = 7776000; -- 90 days auto-cleanup

-- 3. Direct Session Lookup by session_id
CREATE TABLE drm_session_lookup (
    session_id         uuid PRIMARY KEY,
    device_id          text,
    bucket_month       text,
    content_id         text,
    status             text,
    expires_at         timestamp
) WITH default_time_to_live = 7776000;

-- 4. Security & Threat Audit Log (Partitioned by day + shard to prevent hot partitions)
CREATE TABLE security_threat_events (
    bucket_day         text,          -- e.g., '2026-12-07'
    shard_id           int,           -- 0..15 deterministic hash shard
    event_time         timestamp,
    event_id           timeuuid,
    device_id          text,
    ip_address         inet,
    threat_type        text,          -- 'REPLAY_ATTACK', 'INVALID_HMAC', 'REVOKED_CERT', 'RATE_LIMIT'
    severity           text,          -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    endpoint           text,
    metadata           map<text, text>,
    PRIMARY KEY ((bucket_day, shard_id), event_time, event_id)
) WITH CLUSTERING ORDER BY (event_time DESC, event_id DESC)
  AND default_time_to_live = 2592000; -- 30 days retention
```

### B. Redis Data Structures & TTL Strategy

| Key Pattern | Redis Type | Value / Purpose | TTL / Eviction |
| :--- | :--- | :--- | :--- |
| `nonce:{deviceId}:{nonce}` | `String` | `"1"` — Written atomically via `SET ... EX 60 NX` to block replay attacks. | `60s` (`2 ×` timestamp skew window) |
| `rl:dev:{deviceId}` | `Hash` / Lua | Token bucket (`tokens`, `last_refill`) for per-device rate limiting. | `120s` idle expiry |
| `rl:ip:{ip}` | `String` / Lua | Fixed or sliding window counter for IP-level DDoS protection. | `60s` |
| `tok:{tokenHash}` | `Hash` / JSON | Cached active DRM session (`deviceId`, `contentId`, `entitlements`, `exp`). | Matches token TTL (e.g., `900s`) |
| `crl:revoked` | `Set` | Set of revoked X.509 certificate serial numbers synced from CA/DB. | Persistent (updated on revocation) |
| `dev:hmac:{deviceId}` | `String` | Short-lived cached derived HMAC key (encrypted in memory / envelope). | `300s` |

---

## 5. Apple Ecosystem Alignment (If Targeting Apple Devices / FairPlay)

If your project targets **Apple platforms (iOS / macOS / tvOS)** or **Apple-grade DRM standards**, add these specific components:

1. **Hardware-Backed X.509 Keys (Secure Enclave):** Generate device ECDSA P-256 keys inside Apple's **Secure Enclave** so private keys cannot be extracted from compromised devices.
2. **Apple App Attest / DeviceCheck:** Validate `DCAppAttestService` assertions during device registration before issuing an X.509 client certificate.
3. **FairPlay Streaming (FPS) KSM:** If protecting HLS video/audio on Apple devices, add a dedicated **FPS Key Server Module (KSM)** service behind your Spring Boot controller to parse **SPC (Server Playback Context)** payloads and return **CKC (Content Key Context)** responses.

---

## 6. Recommended Project Structure

```text
sentinella-drm/
├── docs/
│   ├── architecture.drawio                # Visual diagram source
│   └── cql/
│       └── 001_init_schema.cql            # Cassandra migrations
├── infra/
│   ├── docker-compose.yml                 # Cassandra, Redis, Kafka, Envoy, Vault
│   └── envoy/
│       └── envoy.yaml                     # mTLS termination & header forwarding
├── backend/                               # Java 17 + Spring Boot 3
│   ├── pom.xml
│   └── src/main/java/com/sentinella/drm/
│       ├── SentinellaApplication.java
│       ├── config/
│       │   ├── SecurityFilterChainConfig.java
│       │   ├── RedisConfig.java
│       │   └── CassandraConfig.java
│       ├── security/
│       │   ├── filter/
│       │   │   ├── RateLimitFilter.java
│       │   │   ├── TimestampValidationFilter.java
│       │   │   ├── CertRevocationFilter.java
│       │   │   ├── NonceReplayFilter.java
│       │   │   └── HmacSignatureFilter.java
│       │   └── crypto/
│       │       ├── HmacValidator.java     # Constant-time SHA-256 check
│       │       └── KeyDerivationService.java
│       ├── domain/
│       │   ├── device/                    # Device registration & cert lifecycle
│       │   ├── license/                   # DRM license & FairPlay KSM bridge
│       │   └── session/                   # Session state & token caching
│       ├── storage/
│       │   ├── cassandra/                 # Repositories & entities
│       │   └── redis/                     # Lua scripts, nonce & CRL stores
│       └── telemetry/
│           ├── ThreatEventPublisher.java  # Async Kafka producer
│           └── DashboardStreamController.java # WebSocket/SSE feed
└── frontend/                              # Real-Time Monitoring Dashboard
    ├── package.json                       # Next.js / React + Tailwind + WebSockets
    └── src/
        ├── app/
        │   ├── page.tsx                   # Live KPIs (RPS, Latency, Active Devices)
        │   ├── threats/page.tsx           # Replay/HMAC/Revoked Cert alerts feed
        │   └── devices/page.tsx           # X.509 Device status & revocation UI
        └── hooks/
            └── useTelemetryStream.ts      # Live WebSocket/SSE subscriber
```

---

## 7. Next Steps

1. **Clarify Apple Scope:** Decide whether "Apple project" means **Apple-grade reliability/architecture** or **Apple FairPlay Streaming + Secure Enclave/App Attest** integration.
2. **Choose Concurrency Stack:** Confirm **Spring WebFlux (Reactive)** vs **Spring MVC** for the backend filters.
3. **Scaffold & Diagram:** Import the Mermaid diagrams into **Eraser.io** (supports Mermaid natively) or **Draw.io** (`Arrange -> Insert -> Advanced -> Mermaid`), and scaffold the `backend/`, `frontend/`, and `infra/` directories.
