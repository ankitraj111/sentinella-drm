package com.sentinella.drm.domain.model;

import java.time.Instant;
import java.util.UUID;

public record DrmSessionRecord(
        UUID sessionId,
        String deviceId,
        String contentId,
        String drmScheme,
        String tokenHash,
        String ipAddress,
        Instant createdAt,
        Instant expiresAt,
        String status
) {}
