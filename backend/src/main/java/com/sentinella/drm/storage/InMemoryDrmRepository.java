package com.sentinella.drm.storage;

import com.sentinella.drm.domain.model.DashboardOverview;
import com.sentinella.drm.domain.model.DeviceRecord;
import com.sentinella.drm.domain.model.DrmSessionRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;
import jakarta.annotation.PostConstruct;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicLong;

@Repository
@ConditionalOnProperty(name = "sentinella.infra.mode", havingValue = "standalone", matchIfMissing = true)
public class InMemoryDrmRepository implements DrmRepository {

    private final ConcurrentHashMap<String, DeviceRecord> devices = new ConcurrentHashMap<>();
    private final ConcurrentLinkedDeque<DrmSessionRecord> sessions = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<SecurityThreatEvent> events = new ConcurrentLinkedDeque<>();
    private final ConcurrentLinkedDeque<Double> recentLatencies = new ConcurrentLinkedDeque<>();

    private final AtomicLong totalRequests = new AtomicLong(0);
    private final AtomicLong licensesIssued = new AtomicLong(0);
    private final AtomicLong threatsBlocked = new AtomicLong(0);
    private final AtomicLong replayBlocked = new AtomicLong(0);
    private final AtomicLong hmacBlocked = new AtomicLong(0);
    private final AtomicLong revokedCertBlocked = new AtomicLong(0);
    private final AtomicLong rateLimitBlocked = new AtomicLong(0);

    @PostConstruct
    void seedAppleDevices() {
        Instant now = Instant.now();
        saveDevice(new DeviceRecord(
                "iphone-17-pro-001", "IOS", "iPhone17,1",
                "91D03DD29D5274D7",
                "E0:FE:5A:72:2F:BC:01:FA:F1:6E:E7:FF:3A:AD:4F:B2:63:BB:54:94:5F:B7:CF:69:98:34:20:03:70:6E:41:BC",
                "ECDSA-P256-SECURE-ENCLAVE", "vault:transit/sentinella-device-kek",
                DeviceRecord.DeviceStatus.ACTIVE, DeviceRecord.AttestationLevel.SECURE_ENCLAVE,
                now.minusSeconds(86400), now.minusSeconds(12)
        ));
        saveDevice(new DeviceRecord(
                "macbook-m4-max-002", "MACOS", "Mac16,1",
                "91D03DD29D5274D8",
                "AE:59:5C:E5:A7:52:F6:75:91:23:88:A3:22:62:5A:24:02:2D:A0:AF:68:67:17:34:AB:C0:21:7F:1B:3D:8E:4B",
                "ECDSA-P256-SECURE-ENCLAVE", "vault:transit/sentinella-device-kek",
                DeviceRecord.DeviceStatus.ACTIVE, DeviceRecord.AttestationLevel.FAIRPLAY_HW,
                now.minusSeconds(64000), now.minusSeconds(35)
        ));
        saveDevice(new DeviceRecord(
                "apple-tv-4k-003", "TVOS", "AppleTV14,1",
                "91D03DD29D5274D9",
                "BF:6B:B4:20:1D:A3:76:80:3F:FB:A4:F3:CB:46:F2:23:FC:57:7D:79:01:DD:3D:58:53:6A:04:F6:75:C6:71:B9",
                "ECDSA-P256-SECURE-ENCLAVE", "vault:transit/sentinella-device-kek",
                DeviceRecord.DeviceStatus.ACTIVE, DeviceRecord.AttestationLevel.APP_ATTEST,
                now.minusSeconds(42000), now.minusSeconds(5)
        ));

        recordThreatEvent(new SecurityThreatEvent(
                UUID.randomUUID().toString(), now.minusSeconds(18),
                "iphone-17-pro-001", "17.253.14.92",
                SecurityThreatEvent.ThreatType.LICENSE_ISSUED,
                SecurityThreatEvent.Severity.INFO,
                "/api/v1/drm/license", 2.4,
                "FairPlay FPS CKC issued via Secure Enclave mTLS",
                Map.of("contentId", "apple-tv-keynote-4k-hdr", "cipher", "AES-256-GCM")
        ));
    }

    @Override
    public void saveDevice(DeviceRecord device) {
        devices.put(device.deviceId(), device);
    }

    @Override
    public Optional<DeviceRecord> findDevice(String deviceId) {
        return Optional.ofNullable(devices.get(deviceId));
    }

    @Override
    public Optional<DeviceRecord> findDeviceByCertSerial(String certSerial) {
        if (certSerial == null) return Optional.empty();
        return devices.values().stream()
                .filter(d -> certSerial.equalsIgnoreCase(d.certSerial()))
                .findFirst();
    }

    @Override
    public List<DeviceRecord> listDevices() {
        return List.copyOf(devices.values());
    }

    @Override
    public void updateDeviceStatus(String deviceId, DeviceRecord.DeviceStatus status) {
        devices.computeIfPresent(deviceId, (id, existing) -> new DeviceRecord(
                existing.deviceId(), existing.platform(), existing.modelIdentifier(),
                existing.certSerial(), existing.certFingerprint(), existing.publicKeyPem(),
                existing.hmacKeyId(), status, existing.attestationLevel(),
                existing.registeredAt(), Instant.now()
        ));
    }

    @Override
    public void saveSession(DrmSessionRecord session) {
        sessions.addFirst(session);
        while (sessions.size() > 500) {
            sessions.removeLast();
        }
    }

    @Override
    public List<DrmSessionRecord> listRecentSessions(int limit) {
        return sessions.stream().limit(limit).toList();
    }

    @Override
    public void recordThreatEvent(SecurityThreatEvent event) {
        events.addFirst(event);
        while (events.size() > 500) {
            events.removeLast();
        }
        recentLatencies.addFirst(event.latencyMs());
        while (recentLatencies.size() > 1000) {
            recentLatencies.removeLast();
        }

        totalRequests.incrementAndGet();
        switch (event.threatType()) {
            case LICENSE_ISSUED -> licensesIssued.incrementAndGet();
            case REPLAY_ATTACK -> {
                threatsBlocked.incrementAndGet();
                replayBlocked.incrementAndGet();
            }
            case INVALID_HMAC -> {
                threatsBlocked.incrementAndGet();
                hmacBlocked.incrementAndGet();
            }
            case REVOKED_CERT, INVALID_CERT -> {
                threatsBlocked.incrementAndGet();
                revokedCertBlocked.incrementAndGet();
            }
            case RATE_LIMIT -> {
                threatsBlocked.incrementAndGet();
                rateLimitBlocked.incrementAndGet();
            }
            case TIMESTAMP_SKEW -> threatsBlocked.incrementAndGet();
            default -> {}
        }
    }

    @Override
    public List<SecurityThreatEvent> listRecentEvents(int limit) {
        return events.stream().limit(limit).toList();
    }

    @Override
    public DashboardOverview buildDashboardOverview(String infraMode) {
        List<Double> sortedLatencies = new ArrayList<>(recentLatencies);
        Collections.sort(sortedLatencies);
        double avg = sortedLatencies.isEmpty() ? 0.0
                : sortedLatencies.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
        double p99 = sortedLatencies.isEmpty() ? 0.0
                : sortedLatencies.get(Math.min(sortedLatencies.size() - 1, (int) Math.floor(sortedLatencies.size() * 0.99)));

        int activeCount = (int) devices.values().stream()
                .filter(d -> d.status() == DeviceRecord.DeviceStatus.ACTIVE).count();
        int revokedCount = (int) devices.values().stream()
                .filter(d -> d.status() == DeviceRecord.DeviceStatus.REVOKED).count();

        return new DashboardOverview(
                totalRequests.get(),
                licensesIssued.get(),
                threatsBlocked.get(),
                replayBlocked.get(),
                hmacBlocked.get(),
                revokedCertBlocked.get(),
                rateLimitBlocked.get(),
                Math.round(avg * 100.0) / 100.0,
                Math.round(p99 * 100.0) / 100.0,
                activeCount,
                revokedCount,
                sessions.size(),
                infraMode,
                Instant.now(),
                listRecentEvents(30)
        );
    }
}
