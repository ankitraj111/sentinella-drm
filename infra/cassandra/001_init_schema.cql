CREATE KEYSPACE IF NOT EXISTS sentinella_drm
WITH replication = {
  'class': 'NetworkTopologyStrategy',
  'datacenter1': 1
};

USE sentinella_drm;

-- 1. Registered Devices & X.509 Certificate Metadata
CREATE TABLE IF NOT EXISTS device_registry (
    device_id          text PRIMARY KEY,
    platform           text,          -- 'IOS', 'MACOS', 'TVOS', 'IPADOS', 'WEB'
    model_identifier   text,          -- e.g., 'iPhone17,1', 'Mac16,1'
    cert_serial        text,
    cert_fingerprint   text,          -- SHA-256 of X.509 DER
    public_key_pem     text,          -- ECDSA P-256 public key from Secure Enclave
    hmac_key_id        text,          -- HashiCorp Vault wrapped key reference
    status             text,          -- 'ACTIVE', 'SUSPENDED', 'REVOKED'
    attestation_level  text,          -- 'SECURE_ENCLAVE', 'APP_ATTEST', 'FAIRPLAY_HW'
    registered_at      timestamp,
    last_seen_at       timestamp
);

CREATE INDEX IF NOT EXISTS idx_device_cert_serial ON device_registry (cert_serial);

-- 2. Active & Historical DRM Sessions (Time-bucketed per device to prevent unbounded partitions)
CREATE TABLE IF NOT EXISTS drm_sessions_by_device (
    device_id          text,
    bucket_month       text,          -- 'YYYY-MM'
    created_at         timestamp,
    session_id         uuid,
    content_id         text,
    drm_scheme         text,          -- 'FAIRPLAY_FPS', 'AES_256_GCM'
    token_hash         text,
    ip_address         text,
    expires_at         timestamp,
    status             text,          -- 'ACTIVE', 'EXPIRED', 'REVOKED'
    PRIMARY KEY ((device_id, bucket_month), created_at, session_id)
) WITH CLUSTERING ORDER BY (created_at DESC, session_id ASC)
  AND default_time_to_live = 7776000;

-- 3. Direct Session Lookup by session_id
CREATE TABLE IF NOT EXISTS drm_session_lookup (
    session_id         uuid PRIMARY KEY,
    device_id          text,
    bucket_month       text,
    content_id         text,
    drm_scheme         text,
    status             text,
    expires_at         timestamp
) WITH default_time_to_live = 7776000;

-- 4. Security & Threat Audit Log (Partitioned by day + shard to avoid hot partitions)
CREATE TABLE IF NOT EXISTS security_threat_events (
    bucket_day         text,          -- 'YYYY-MM-DD'
    shard_id           int,           -- 0..15
    event_time         timestamp,
    event_id           uuid,
    device_id          text,
    ip_address         text,
    threat_type        text,          -- 'REPLAY_ATTACK', 'INVALID_HMAC', 'REVOKED_CERT', 'RATE_LIMIT', 'TIMESTAMP_SKEW', 'LICENSE_ISSUED'
    severity           text,          -- 'INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    endpoint           text,
    latency_ms         double,
    metadata           map<text, text>,
    PRIMARY KEY ((bucket_day, shard_id), event_time, event_id)
) WITH CLUSTERING ORDER BY (event_time DESC, event_id DESC)
  AND default_time_to_live = 2592000;
