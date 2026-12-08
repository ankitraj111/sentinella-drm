package com.sentinella.drm.domain.model;

import java.time.Instant;

public record DeviceRecord(
        String deviceId,
        String platform,
        String modelIdentifier,
        String certSerial,
        String certFingerprint,
        String publicKeyPem,
        String hmacKeyId,
        DeviceStatus status,
        AttestationLevel attestationLevel,
        Instant registeredAt,
        Instant lastSeenAt
) {
    public enum DeviceStatus {
        ACTIVE, SUSPENDED, REVOKED
    }

    public enum AttestationLevel {
        SECURE_ENCLAVE, APP_ATTEST, FAIRPLAY_HW, SOFTWARE
    }
}
