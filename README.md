# Sentinella DRM — Zero-Trust FairPlay & Media Security Platform

> **High-throughput, hardware-rooted DRM & FairPlay Streaming (FPS) Key Server Module (KSM) platform** engineered with **Java 21 (Virtual Threads)**, **Spring Boot 4**, **BouncyCastle**, **Envoy TLS 1.3 mTLS**, **Redis Lua**, **Apache Cassandra**, **HashiCorp Vault**, **Redpanda/Kafka**, a **Native Apple Swift SDK**, and a **Next.js Role-Based SOC Dashboard**.

---

## System Architecture

```mermaid
flowchart LR
    SWIFT["Apple Client (Swift SDK)<br/>CryptoKit + Secure Enclave"] -->|"TLS 1.3 mTLS + X.509<br/>HMAC-SHA256 + Nonce"| ENVOY["Envoy Proxy Edge"]
    ENVOY --> FILTER["5-Stage Security Filter<br/>(Java 21 + BouncyCastle)"]
    FILTER -->|"Lua Token Bucket<br/>Lua Nonce SET NX + CRL"| REDIS[("Redis 7")]
    FILTER -->|"FairPlay KSM<br/>AES-256-GCM CKC"| KSM["License & Cert Engine"]
    KSM <-->|"HKDF Master Seed<br/>Transit KEK"| VAULT["HashiCorp Vault"]
    KSM -->|"Time-Bucketed Sessions<br/>Sharded Audit Events"| CASS[("Apache Cassandra")]
    KSM -->|"Real-Time Events"| KAFKA["Redpanda / Kafka + SSE"]
    KAFKA --> UI["Next.js SOC Portal<br/>/ (Showcase) · /console (Admin) · /auditor"]
```

---

## Key Engineering Highlights

- **5-Stage Cheap-to-Expensive Filter Chain** ([SentinellaDrmFilter.java](backend/src/main/java/com/sentinella/drm/security/filter/SentinellaDrmFilter.java)):
  1. **Redis Lua Token Bucket Rate Limiter** ([token_bucket.lua](backend/src/main/resources/lua/token_bucket.lua)) — blocks bursts (`HTTP 429`) before cryptographic CPU work.
  2. **Timestamp Skew Guard (±30s)** — rejects stale requests before touching Redis.
  3. **X.509 & Redis CRL Revocation Check** — validates client certificate serials and blocks revoked devices (`HTTP 403` in `< 0.2 ms`).
  4. **Atomic One-Time Nonce Lock** ([nonce_lock.lua](backend/src/main/resources/lua/nonce_lock.lua)) — `SET NX PX` prevents replay attacks (`HTTP 401`).
  5. **Constant-Time HMAC-SHA256 Verification** ([CryptoService.java](backend/src/main/java/com/sentinella/drm/security/crypto/CryptoService.java)) — `MessageDigest.isEqual` over canonical payload using per-device HKDF-SHA256 keys.
- **Native Apple Swift Package** ([clients/apple-swift/](clients/apple-swift/)): Implements `CryptoKit` HKDF-SHA256 + HMAC-SHA256 signing matching the Java backend byte-for-byte, plus Secure Enclave ECDSA P-256 key generation (`kSecAttrTokenIDSecureEnclave`).
- **Dynamic Device Enrollment & Root CA Signing**: BouncyCastle `JcaX509v3CertificateBuilder` issues ECDSA P-256 certificates (`POST /api/v1/devices/enroll`) for newly registered Apple devices.
- **Role-Based Access Control (RBAC)**: Signed HS256 JWT separates `ROLE_SECOPS_ADMIN` (`/console` — X.509 enrollment, CRL revocation, Attack Lab) from `ROLE_AUDITOR` (`/auditor` — read-only compliance telemetry & CSV/JSON forensic exports).
- **Observability & Benchmarking**: Micrometer custom metrics (`/actuator/prometheus`), prebuilt Grafana JSON ([sentinella-drm-dashboard.json](infra/grafana/sentinella-drm-dashboard.json)), Grafana `k6` load suite ([k6-sentinella-benchmark.js](loadtest/k6-sentinella-benchmark.js)), and GitHub Actions CI ([ci.yml](.github/workflows/ci.yml)).

---

## Repository Structure

```text
├── backend/                  # Java 21 + Spring Boot 4 + BouncyCastle + Redis Lua + Cassandra + Kafka
├── clients/apple-swift/      # Swift 5.9+ Apple SDK (CryptoKit HKDF/HMAC + Secure Enclave SecKey)
├── frontend/                 # Next.js 16 + TypeScript + Tailwind v4 + Framer Motion + Recharts (Dark/Light)
│   ├── src/app/page.tsx      # Startup Product Showcase + Live FairPlay Playground
│   ├── src/app/login/        # Role-Aware Operator Login Portal
│   ├── src/app/console/      # SecOps Admin Control Plane (Sidebar, Cmd+K, Attack Lab, Device Vault)
│   └── src/app/auditor/      # Read-Only Compliance & Threat Audit Portal
├── infra/                    # Docker Compose (Cassandra, Redis, Redpanda, Vault, Envoy mTLS), PKI & Grafana
├── loadtest/                 # Grafana k6 throughput & replay-storm benchmark
└── docs/                     # Draw.io architecture XML, Excalidraw wireframe, Figma design tokens
```

---

## Quick Start

### Standalone Mode (Local Dev — Zero External Dependencies)
```bash
# 1. Start Java 21 Spring Boot backend (:8080)
cd backend && ./mvnw spring-boot:run

# 2. Start Next.js frontend (:3000)
cd frontend && npm install && npm run dev

# 3. Run unit & integration tests
cd backend && ./mvnw test
cd clients/apple-swift && swift test
```

### Demo Operator Credentials
- **SecOps Admin (Full Control -> `/console`):** `secops@sentinella.apple` / `Sentinella!2026`
- **SOC Auditor (Read-Only -> `/auditor`):** `auditor@sentinella.apple` / `Auditor!2026`

### Distributed Production Mode (Docker Compose)
```bash
./infra/certs/generate-pki.sh
docker compose -f infra/docker-compose.yml up -d
./infra/vault/init-vault.sh
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.arguments="--spring.profiles.active=distributed"
k6 run loadtest/k6-sentinella-benchmark.js
```
