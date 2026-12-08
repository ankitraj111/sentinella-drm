package com.sentinella.drm.security.auth;

import com.sentinella.drm.security.crypto.CryptoService;
import com.sentinella.drm.security.crypto.VaultKeyClient;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;

@Service
public class OperatorJwtService {

    private static final long TOKEN_TTL_SECONDS = 3600;
    private static final Base64.Encoder B64_ENC = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_DEC = Base64.getUrlDecoder();

    private final CryptoService cryptoService;
    private final VaultKeyClient vaultKeyClient;
    private final ObjectMapper objectMapper;

    public OperatorJwtService(
            CryptoService cryptoService,
            VaultKeyClient vaultKeyClient,
            ObjectMapper objectMapper
    ) {
        this.cryptoService = cryptoService;
        this.vaultKeyClient = vaultKeyClient;
        this.objectMapper = objectMapper;
    }

    public Optional<OperatorPrincipal> authenticateCredentials(String email, String password) {
        if (("secops@sentinella.dev".equalsIgnoreCase(email) || "secops@sentinella.apple".equalsIgnoreCase(email))
                && "Sentinella!2026".equals(password)) {
            return Optional.of(new OperatorPrincipal(email.toLowerCase(), "SECOPS_ADMIN"));
        }
        if (("auditor@sentinella.dev".equalsIgnoreCase(email) || "auditor@sentinella.apple".equalsIgnoreCase(email))
                && "Auditor!2026".equals(password)) {
            return Optional.of(new OperatorPrincipal(email.toLowerCase(), "AUDITOR"));
        }
        return Optional.empty();
    }

    public String issueToken(OperatorPrincipal principal) {
        try {
            String header = B64_ENC.encodeToString("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
            long exp = Instant.now().plusSeconds(TOKEN_TTL_SECONDS).getEpochSecond();
            String payloadJson = objectMapper.writeValueAsString(Map.of(
                    "sub", principal.email(),
                    "role", principal.role(),
                    "exp", exp
            ));
            String payload = B64_ENC.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
            String signingInput = header + "." + payload;
            String signature = cryptoService.computeHmacSha256Hex(signingKey(), signingInput);
            return signingInput + "." + signature;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to issue operator JWT", e);
        }
    }

    @SuppressWarnings("unchecked")
    public Optional<OperatorPrincipal> verifyToken(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return Optional.empty();
            String signingInput = parts[0] + "." + parts[1];
            if (!cryptoService.verifyHmacConstantTime(signingKey(), signingInput, parts[2])) {
                return Optional.empty();
            }
            String json = new String(B64_DEC.decode(parts[1]), StandardCharsets.UTF_8);
            Map<String, Object> claims = objectMapper.readValue(json, Map.class);
            long exp = ((Number) claims.get("exp")).longValue();
            if (Instant.now().getEpochSecond() > exp) {
                return Optional.empty();
            }
            return Optional.of(new OperatorPrincipal(
                    String.valueOf(claims.get("sub")),
                    String.valueOf(claims.get("role"))
            ));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private byte[] signingKey() {
        return cryptoService.deriveDeviceHmacKey("sentinella-operator-jwt", vaultKeyClient.getMasterHmacSeed());
    }

    public record OperatorPrincipal(String email, String role) {}
}
