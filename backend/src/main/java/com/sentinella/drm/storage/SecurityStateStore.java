package com.sentinella.drm.storage;

import java.util.Optional;
import java.util.Set;

public interface SecurityStateStore {

    RateLimitDecision consumeTokenBucket(String bucketKey, long capacity, long refillPerSec);

    boolean acquireNonceLock(String deviceId, String nonce, long ttlMs);

    boolean isCertRevoked(String certSerial);

    void revokeCertSerial(String certSerial);

    void restoreCertSerial(String certSerial);

    Set<String> listRevokedSerials();

    void cacheSessionToken(String tokenHash, String sessionJson, long ttlSeconds);

    Optional<String> getCachedSessionToken(String tokenHash);

    record RateLimitDecision(boolean allowed, long remainingTokens, long retryAfterMs) {}
}
