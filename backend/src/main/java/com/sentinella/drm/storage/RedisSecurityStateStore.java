package com.sentinella.drm.storage;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.ResourceScriptSource;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Component
@ConditionalOnProperty(name = "sentinella.infra.mode", havingValue = "distributed")
public class RedisSecurityStateStore implements SecurityStateStore {

    private static final String CRL_SET_KEY = "crl:revoked";

    private final StringRedisTemplate redisTemplate;
    private final DefaultRedisScript<List> tokenBucketScript;
    private final DefaultRedisScript<Long> nonceLockScript;

    public RedisSecurityStateStore(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;

        this.tokenBucketScript = new DefaultRedisScript<>();
        this.tokenBucketScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/token_bucket.lua")));
        this.tokenBucketScript.setResultType(List.class);

        this.nonceLockScript = new DefaultRedisScript<>();
        this.nonceLockScript.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/nonce_lock.lua")));
        this.nonceLockScript.setResultType(Long.class);
    }

    @Override
    public RateLimitDecision consumeTokenBucket(String bucketKey, long capacity, long refillPerSec) {
        List<?> result = redisTemplate.execute(
                tokenBucketScript,
                List.of("rl:" + bucketKey),
                String.valueOf(capacity),
                String.valueOf(refillPerSec),
                String.valueOf(System.currentTimeMillis()),
                "1"
        );
        if (result == null || result.size() < 3) {
            return new RateLimitDecision(true, capacity, 0);
        }
        boolean allowed = ((Number) result.get(0)).longValue() == 1L;
        long remaining = ((Number) result.get(1)).longValue();
        long retryAfter = ((Number) result.get(2)).longValue();
        return new RateLimitDecision(allowed, remaining, retryAfter);
    }

    @Override
    public boolean acquireNonceLock(String deviceId, String nonce, long ttlMs) {
        Long accepted = redisTemplate.execute(
                nonceLockScript,
                List.of("nonce:" + deviceId + ":" + nonce),
                String.valueOf(ttlMs)
        );
        return accepted != null && accepted == 1L;
    }

    @Override
    public boolean isCertRevoked(String certSerial) {
        if (certSerial == null || certSerial.isBlank()) return false;
        Boolean member = redisTemplate.opsForSet().isMember(CRL_SET_KEY, certSerial.toUpperCase());
        return Boolean.TRUE.equals(member);
    }

    @Override
    public void revokeCertSerial(String certSerial) {
        if (certSerial != null && !certSerial.isBlank()) {
            redisTemplate.opsForSet().add(CRL_SET_KEY, certSerial.toUpperCase());
        }
    }

    @Override
    public void restoreCertSerial(String certSerial) {
        if (certSerial != null && !certSerial.isBlank()) {
            redisTemplate.opsForSet().remove(CRL_SET_KEY, certSerial.toUpperCase());
        }
    }

    @Override
    public Set<String> listRevokedSerials() {
        Set<String> members = redisTemplate.opsForSet().members(CRL_SET_KEY);
        return members == null ? Set.of() : members;
    }

    @Override
    public void cacheSessionToken(String tokenHash, String sessionJson, long ttlSeconds) {
        redisTemplate.opsForValue().set("tok:" + tokenHash, sessionJson, Duration.ofSeconds(ttlSeconds));
    }

    @Override
    public Optional<String> getCachedSessionToken(String tokenHash) {
        return Optional.ofNullable(redisTemplate.opsForValue().get("tok:" + tokenHash));
    }
}
