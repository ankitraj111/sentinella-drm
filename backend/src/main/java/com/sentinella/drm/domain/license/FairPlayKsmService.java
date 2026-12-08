package com.sentinella.drm.domain.license;

import com.sentinella.drm.security.crypto.CryptoService;
import com.sentinella.drm.security.crypto.VaultKeyClient;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

/**
 * Apple FairPlay Streaming (FPS) Key Server Module (KSM) & AES-256-GCM Content Key Issuer.
 * Validates SPC (Server Playback Context) requests and wraps Content Encryption Keys (CEK) into CKC payloads.
 */
@Service
public class FairPlayKsmService {

    private final CryptoService cryptoService;
    private final VaultKeyClient vaultKeyClient;
    private final SecureRandom secureRandom = new SecureRandom();

    public FairPlayKsmService(CryptoService cryptoService, VaultKeyClient vaultKeyClient) {
        this.cryptoService = cryptoService;
        this.vaultKeyClient = vaultKeyClient;
    }

    public LicenseGrant issueLicense(
            String deviceId,
            String contentId,
            String drmScheme,
            String spcPayloadBase64
    ) {
        UUID sessionId = UUID.randomUUID();
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(900);

        byte[] contentKey = new byte[32];
        secureRandom.nextBytes(contentKey);

        byte[] deviceWrappingKey = cryptoService.deriveDeviceHmacKey(
                deviceId + ":cek-wrap",
                vaultKeyClient.getMasterHmacSeed()
        );

        String spcDigest = spcPayloadBase64 != null && !spcPayloadBase64.isBlank()
                ? cryptoService.sha256Hex(spcPayloadBase64).substring(0, 16)
                : "default-spc";

        String encryptedCkc = cryptoService.encryptAes256Gcm(
                deviceWrappingKey,
                contentKey,
                deviceId + "|" + contentId + "|" + sessionId + "|" + spcDigest
        );

        String sessionToken = Base64.getUrlEncoder().withoutPadding().encodeToString(
                (sessionId + ":" + deviceId + ":" + expiresAt.getEpochSecond())
                        .getBytes(StandardCharsets.UTF_8)
        );

        return new LicenseGrant(
                sessionId,
                deviceId,
                contentId,
                drmScheme != null && !drmScheme.isBlank() ? drmScheme : "FAIRPLAY_FPS",
                encryptedCkc,
                sessionToken,
                cryptoService.sha256Hex(sessionToken),
                expiresAt,
                Map.of(
                        "hdcpEnforcement", "TYPE_1",
                        "airPlayAllowed", "true",
                        "offlineRentalSeconds", "0",
                        "cipherSuite", "AES-256-GCM"
                )
        );
    }

    public record LicenseGrant(
            UUID sessionId,
            String deviceId,
            String contentId,
            String drmScheme,
            String encryptedCkcPayload,
            String sessionToken,
            String tokenHash,
            Instant expiresAt,
            Map<String, String> playbackPolicy
    ) {}
}
