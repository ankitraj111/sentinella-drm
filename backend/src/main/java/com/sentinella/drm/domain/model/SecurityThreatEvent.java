package com.sentinella.drm.domain.model;

import java.time.Instant;
import java.util.Map;

public record SecurityThreatEvent(
        String eventId,
        Instant timestamp,
        String deviceId,
        String ipAddress,
        ThreatType threatType,
        Severity severity,
        String endpoint,
        double latencyMs,
        String message,
        Map<String, String> metadata
) {
    public enum ThreatType {
        LICENSE_ISSUED,
        REPLAY_ATTACK,
        INVALID_HMAC,
        REVOKED_CERT,
        INVALID_CERT,
        RATE_LIMIT,
        TIMESTAMP_SKEW,
        DEVICE_REGISTERED,
        CERT_REVOKED_ACTION
    }

    public enum Severity {
        INFO, LOW, MEDIUM, HIGH, CRITICAL
    }
}
