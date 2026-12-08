package com.sentinella.drm.storage;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
@ConditionalOnProperty(name = "sentinella.infra.mode", havingValue = "standalone", matchIfMissing = true)
public class InMemorySecurityStateStore implements SecurityStateStore {

    private static final class Bucket {
        double tokens;
        long lastRefillMs;

        Bucket(double tokens, long lastRefillMs) {
            this.tokens = tokens;
            this.lastRefillMs = lastRefillMs;
        }
    }

    private record CachedEntry(String value, long expiresAtMs) {}

    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Long> nonces = new ConcurrentHashMap<>();
    private final Set<String> revokedSerials = ConcurrentHashMap.newKeySet();
    private final ConcurrentHashMap<String, CachedEntry> sessionCache = new ConcurrentHashMap<>();

    @Override
    public RateLimitDecision consumeTokenBucket(String bucketKey, long capacity, long refillPerSec) {
        long nowMs = System.currentTimeMillis();
        Bucket bucket = buckets.computeIfAbsent(bucketKey, k -> new Bucket(capacity, nowMs));
        synchronized (bucket) {
            double elapsedSec = Math.max(0.0, (nowMs - bucket.lastRefillMs) / 1000.0);
            bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * refillPerSec);
            bucket.lastRefillMs = nowMs;

            if (bucket.tokens >= 1.0) {
                bucket.tokens -= 1.0;
                return new RateLimitDecision(true, (long) Math.floor(bucket.tokens), 0);
            }
            long retryAfterMs = (long) Math.ceil(((1.0 - bucket.tokens) / refillPerSec) * 1000.0);
            return new RateLimitDecision(false, 0, retryAfterMs);
        }
    }

    @Override
    public boolean acquireNonceLock(String deviceId, String nonce, long ttlMs) {
        long nowMs = System.currentTimeMillis();
        if (nonces.size() > 50_000) {
            nonces.entrySet().removeIf(e -> e.getValue() < nowMs);
        }
        String key = deviceId + ":" + nonce;
        long expiresAt = nowMs + ttlMs;
        Long existing = nonces.compute(key, (k, prev) -> (prev == null || prev < nowMs) ? expiresAt : prev);
        return existing != null && existing == expiresAt;
    }

    @Override
    public boolean isCertRevoked(String certSerial) {
        return certSerial != null && revokedSerials.contains(certSerial.toUpperCase());
    }

    @Override
    public void revokeCertSerial(String certSerial) {
        if (certSerial != null && !certSerial.isBlank()) {
            revokedSerials.add(certSerial.toUpperCase());
        }
    }

    @Override
    public void restoreCertSerial(String certSerial) {
        if (certSerial != null && !certSerial.isBlank()) {
            revokedSerials.remove(certSerial.toUpperCase());
        }
    }

    @Override
    public Set<String> listRevokedSerials() {
        return Set.copyOf(revokedSerials);
    }

    @Override
    public void cacheSessionToken(String tokenHash, String sessionJson, long ttlSeconds) {
        sessionCache.put(tokenHash, new CachedEntry(sessionJson, System.currentTimeMillis() + ttlSeconds * 1000L));
    }

    @Override
    public Optional<String> getCachedSessionToken(String tokenHash) {
        CachedEntry entry = sessionCache.get(tokenHash);
        if (entry == null || entry.expiresAtMs() < System.currentTimeMillis()) {
            sessionCache.remove(tokenHash);
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }
}
