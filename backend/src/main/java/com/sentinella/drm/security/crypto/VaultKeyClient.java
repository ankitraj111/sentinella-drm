package com.sentinella.drm.security.crypto;

import com.sentinella.drm.config.SentinellaProperties;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Integrates with HashiCorp Vault KV v2 for master HMAC seed and FairPlay ASK retrieval,
 * with local fallback caching when Vault is disabled in standalone mode.
 */
@Service
public class VaultKeyClient {

    private final SentinellaProperties properties;
    private final RestClient restClient;
    private final Map<String, String> secretCache = new ConcurrentHashMap<>();

    public VaultKeyClient(SentinellaProperties properties) {
        this.properties = properties;
        this.restClient = RestClient.builder()
                .baseUrl(properties.vault().address())
                .build();
    }

    @SuppressWarnings("unchecked")
    public String getMasterHmacSeed() {
        return secretCache.computeIfAbsent("hmac_master_seed", k -> {
            if (!properties.vault().enabled()) {
                return properties.security().hmacMasterSeed();
            }
            try {
                Map<String, Object> response = restClient.get()
                        .uri("/v1/sentinella/data/master")
                        .header("X-Vault-Token", properties.vault().token())
                        .retrieve()
                        .body(Map.class);
                if (response != null && response.get("data") instanceof Map<?, ?> data) {
                    Object nested = data.get("data");
                    if (nested instanceof Map<?, ?> inner && inner.get("hmac_master_seed") != null) {
                        return inner.get("hmac_master_seed").toString();
                    }
                }
            } catch (Exception ignored) {
                // Fallback to configured seed if Vault is temporarily unreachable during boot
            }
            return properties.security().hmacMasterSeed();
        });
    }
}
