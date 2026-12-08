package com.sentinella.drm.storage;

import com.sentinella.drm.domain.model.DashboardOverview;
import com.sentinella.drm.domain.model.DeviceRecord;
import com.sentinella.drm.domain.model.DrmSessionRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.cassandra.core.cql.CqlTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Apache Cassandra implementation for distributed production deployments.
 * Mirrors recent events in-process for sub-millisecond dashboard snapshots while writing durably to Cassandra.
 */
@Repository
@ConditionalOnProperty(name = "sentinella.infra.mode", havingValue = "distributed")
public class CassandraDrmRepository implements DrmRepository {

    private static final DateTimeFormatter MONTH_FMT = DateTimeFormatter.ofPattern("yyyy-MM").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DAY_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZoneOffset.UTC);

    private final CqlTemplate cqlTemplate;
    private final InMemoryDrmRepository fallbackProjection = new InMemoryDrmRepository();

    public CassandraDrmRepository(CqlTemplate cqlTemplate) {
        this.cqlTemplate = cqlTemplate;
        this.fallbackProjection.seedAppleDevices();
        listDevices().forEach(fallbackProjection::saveDevice);
    }

    @Override
    public void saveDevice(DeviceRecord d) {
        cqlTemplate.execute(
                """
                INSERT INTO device_registry
                (device_id, platform, model_identifier, cert_serial, cert_fingerprint, public_key_pem, hmac_key_id, status, attestation_level, registered_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                d.deviceId(), d.platform(), d.modelIdentifier(), d.certSerial(), d.certFingerprint(),
                d.publicKeyPem(), d.hmacKeyId(), d.status().name(), d.attestationLevel().name(),
                d.registeredAt(), d.lastSeenAt()
        );
        fallbackProjection.saveDevice(d);
    }

    @Override
    public Optional<DeviceRecord> findDevice(String deviceId) {
        List<DeviceRecord> rows = cqlTemplate.query(
                "SELECT device_id, platform, model_identifier, cert_serial, cert_fingerprint, public_key_pem, hmac_key_id, status, attestation_level, registered_at, last_seen_at FROM device_registry WHERE device_id = ?",
                (rs, rowNum) -> new DeviceRecord(
                        rs.getString("device_id"),
                        rs.getString("platform"),
                        rs.getString("model_identifier"),
                        rs.getString("cert_serial"),
                        rs.getString("cert_fingerprint"),
                        rs.getString("public_key_pem"),
                        rs.getString("hmac_key_id"),
                        DeviceRecord.DeviceStatus.valueOf(rs.getString("status")),
                        DeviceRecord.AttestationLevel.valueOf(rs.getString("attestation_level")),
                        rs.getInstant("registered_at"),
                        rs.getInstant("last_seen_at")
                ),
                deviceId
        );
        return rows.stream().findFirst().or(() -> fallbackProjection.findDevice(deviceId));
    }

    @Override
    public Optional<DeviceRecord> findDeviceByCertSerial(String certSerial) {
        List<DeviceRecord> rows = cqlTemplate.query(
                "SELECT device_id, platform, model_identifier, cert_serial, cert_fingerprint, public_key_pem, hmac_key_id, status, attestation_level, registered_at, last_seen_at FROM device_registry WHERE cert_serial = ? LIMIT 1",
                (rs, rowNum) -> new DeviceRecord(
                        rs.getString("device_id"),
                        rs.getString("platform"),
                        rs.getString("model_identifier"),
                        rs.getString("cert_serial"),
                        rs.getString("cert_fingerprint"),
                        rs.getString("public_key_pem"),
                        rs.getString("hmac_key_id"),
                        DeviceRecord.DeviceStatus.valueOf(rs.getString("status")),
                        DeviceRecord.AttestationLevel.valueOf(rs.getString("attestation_level")),
                        rs.getInstant("registered_at"),
                        rs.getInstant("last_seen_at")
                ),
                certSerial
        );
        return rows.stream().findFirst().or(() -> fallbackProjection.findDeviceByCertSerial(certSerial));
    }

    @Override
    public List<DeviceRecord> listDevices() {
        List<DeviceRecord> rows = cqlTemplate.query(
                "SELECT device_id, platform, model_identifier, cert_serial, cert_fingerprint, public_key_pem, hmac_key_id, status, attestation_level, registered_at, last_seen_at FROM device_registry LIMIT 200",
                (rs, rowNum) -> new DeviceRecord(
                        rs.getString("device_id"),
                        rs.getString("platform"),
                        rs.getString("model_identifier"),
                        rs.getString("cert_serial"),
                        rs.getString("cert_fingerprint"),
                        rs.getString("public_key_pem"),
                        rs.getString("hmac_key_id"),
                        DeviceRecord.DeviceStatus.valueOf(rs.getString("status")),
                        DeviceRecord.AttestationLevel.valueOf(rs.getString("attestation_level")),
                        rs.getInstant("registered_at"),
                        rs.getInstant("last_seen_at")
                )
        );
        return rows.isEmpty() ? fallbackProjection.listDevices() : rows;
    }

    @Override
    public void updateDeviceStatus(String deviceId, DeviceRecord.DeviceStatus status) {
        cqlTemplate.execute(
                "UPDATE device_registry SET status = ?, last_seen_at = ? WHERE device_id = ?",
                status.name(), Instant.now(), deviceId
        );
        fallbackProjection.updateDeviceStatus(deviceId, status);
    }

    @Override
    public void saveSession(DrmSessionRecord s) {
        String bucketMonth = MONTH_FMT.format(s.createdAt());
        cqlTemplate.execute(
                """
                INSERT INTO drm_sessions_by_device
                (device_id, bucket_month, created_at, session_id, content_id, drm_scheme, token_hash, ip_address, expires_at, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                s.deviceId(), bucketMonth, s.createdAt(), s.sessionId(), s.contentId(),
                s.drmScheme(), s.tokenHash(), s.ipAddress(), s.expiresAt(), s.status()
        );
        cqlTemplate.execute(
                "INSERT INTO drm_session_lookup (session_id, device_id, bucket_month, content_id, drm_scheme, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                s.sessionId(), s.deviceId(), bucketMonth, s.contentId(), s.drmScheme(), s.status(), s.expiresAt()
        );
        fallbackProjection.saveSession(s);
    }

    @Override
    public List<DrmSessionRecord> listRecentSessions(int limit) {
        List<DrmSessionRecord> rows = cqlTemplate.query(
                "SELECT session_id, device_id, content_id, drm_scheme, expires_at, status FROM drm_session_lookup LIMIT ?",
                (rs, rowNum) -> new DrmSessionRecord(
                        rs.getUuid("session_id"),
                        rs.getString("device_id"),
                        rs.getString("content_id"),
                        rs.getString("drm_scheme"),
                        "",
                        "",
                        Instant.now(),
                        rs.getInstant("expires_at"),
                        rs.getString("status")
                ),
                limit
        );
        return rows.isEmpty() ? fallbackProjection.listRecentSessions(limit) : rows;
    }

    @Override
    public void recordThreatEvent(SecurityThreatEvent e) {
        String bucketDay = DAY_FMT.format(e.timestamp());
        int shardId = Math.abs((e.deviceId() != null ? e.deviceId() : "unknown").hashCode()) % 16;
        cqlTemplate.execute(
                """
                INSERT INTO security_threat_events
                (bucket_day, shard_id, event_time, event_id, device_id, ip_address, threat_type, severity, endpoint, latency_ms, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bucketDay, shardId, e.timestamp(), UUID.fromString(e.eventId()),
                e.deviceId(), e.ipAddress(), e.threatType().name(), e.severity().name(),
                e.endpoint(), e.latencyMs(), e.metadata()
        );
        fallbackProjection.recordThreatEvent(e);
    }

    @Override
    public List<SecurityThreatEvent> listRecentEvents(int limit) {
        return fallbackProjection.listRecentEvents(limit);
    }

    @Override
    public DashboardOverview buildDashboardOverview(String infraMode) {
        return fallbackProjection.buildDashboardOverview(infraMode);
    }
}
