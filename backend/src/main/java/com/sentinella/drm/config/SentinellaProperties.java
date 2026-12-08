package com.sentinella.drm.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "sentinella")
public record SentinellaProperties(
        Infra infra,
        Security security,
        Vault vault
) {
    public record Infra(String mode) {}

    public record Security(
            long timestampSkewSeconds,
            long nonceTtlSeconds,
            long rateLimitCapacity,
            long rateLimitRefillPerSec,
            boolean enforceMtlsHeaders,
            String rootCaPath,
            String hmacMasterSeed
    ) {}

    public record Vault(
            boolean enabled,
            String address,
            String token
    ) {}
}
