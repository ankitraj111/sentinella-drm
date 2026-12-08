package com.sentinella.drm.domain.model;

import java.time.Instant;
import java.util.List;

public record DashboardOverview(
        long totalRequests,
        long licensesIssued,
        long threatsBlocked,
        long replayAttacksBlocked,
        long invalidHmacBlocked,
        long revokedCertBlocked,
        long rateLimitBlocked,
        double avgLatencyMs,
        double p99LatencyMs,
        int activeDevices,
        int revokedDevices,
        int activeSessions,
        String infraMode,
        Instant generatedAt,
        List<SecurityThreatEvent> recentEvents
) {}
