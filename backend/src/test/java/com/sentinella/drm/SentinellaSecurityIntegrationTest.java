package com.sentinella.drm;

import com.sentinella.drm.security.crypto.CryptoService;
import com.sentinella.drm.security.crypto.VaultKeyClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SentinellaSecurityIntegrationTest {

    private static final String DEVICE_ID = "iphone-17-pro-001";
    private static final String CERT_SERIAL = "91D03DD29D5274D7";
    private static final String LICENSE_BODY = "{\"contentId\":\"apple-tv-4k-test\",\"drmScheme\":\"FAIRPLAY_FPS\",\"spcPayload\":\"U1BD\"}";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CryptoService cryptoService;

    @Autowired
    private VaultKeyClient vaultKeyClient;

    @Autowired
    private ObjectMapper objectMapper;

    private String signRequest(String deviceId, String ts, String nonce, String body) {
        byte[] key = cryptoService.deriveDeviceHmacKey(deviceId, vaultKeyClient.getMasterHmacSeed());
        String canonical = String.join("\n", "POST", "/api/v1/drm/license", ts, nonce, deviceId, cryptoService.sha256Hex(body));
        return cryptoService.computeHmacSha256Hex(key, canonical);
    }

    private String loginAs(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        return root.get("token").asText();
    }

    @Test
    void validAppleFairPlayLicenseRequestPassesAllFiveFilters() throws Exception {
        String ts = String.valueOf(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        String sig = signRequest(DEVICE_ID, ts, nonce, LICENSE_BODY);

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", DEVICE_ID)
                        .header("X-Client-Cert-Serial", CERT_SERIAL)
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", nonce)
                        .header("X-Signature", sig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRANTED"))
                .andExpect(jsonPath("$.drmScheme").value("FAIRPLAY_FPS"))
                .andExpect(jsonPath("$.encryptedCkcPayload").isNotEmpty())
                .andExpect(jsonPath("$.playbackPolicy.cipherSuite").value("AES-256-GCM"));
    }

    @Test
    void replayAttackWithSameNonceIsBlocked() throws Exception {
        String ts = String.valueOf(Instant.now().getEpochSecond());
        String reusedNonce = "replay-test-" + UUID.randomUUID();
        String sig = signRequest(DEVICE_ID, ts, reusedNonce, LICENSE_BODY);

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", DEVICE_ID)
                        .header("X-Client-Cert-Serial", CERT_SERIAL)
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", reusedNonce)
                        .header("X-Signature", sig))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", DEVICE_ID)
                        .header("X-Client-Cert-Serial", CERT_SERIAL)
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", reusedNonce)
                        .header("X-Signature", sig))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("REPLAY_ATTACK_DETECTED"));
    }

    @Test
    void tamperedHmacSignatureIsRejected() throws Exception {
        String ts = String.valueOf(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", DEVICE_ID)
                        .header("X-Client-Cert-Serial", CERT_SERIAL)
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", nonce)
                        .header("X-Signature", "0000deadbeef"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("INVALID_HMAC_SIGNATURE"));
    }

    @Test
    void staleTimestampOutsideSkewWindowIsRejected() throws Exception {
        String staleTs = String.valueOf(Instant.now().minusSeconds(120).getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        String sig = signRequest(DEVICE_ID, staleTs, nonce, LICENSE_BODY);

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", DEVICE_ID)
                        .header("X-Client-Cert-Serial", CERT_SERIAL)
                        .header("X-Timestamp", staleTs)
                        .header("X-Nonce", nonce)
                        .header("X-Signature", sig))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("TIMESTAMP_OUT_OF_WINDOW"));
    }

    @Test
    void adminRbacProtectsRevocationAndEnrollment() throws Exception {
        // Unauthenticated request -> 401
        mockMvc.perform(post("/api/v1/devices/macbook-m4-max-002/revoke"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("OPERATOR_AUTH_REQUIRED"));

        // Auditor role -> 403
        String auditorToken = loginAs("auditor@sentinella.apple", "Auditor!2026");
        mockMvc.perform(post("/api/v1/devices/macbook-m4-max-002/revoke")
                        .header("Authorization", "Bearer " + auditorToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("INSUFFICIENT_PRIVILEGES"));

        // SecOps Admin role -> 200 revoke, blocked license, then restore
        String adminToken = loginAs("secops@sentinella.apple", "Sentinella!2026");
        mockMvc.perform(post("/api/v1/devices/macbook-m4-max-002/revoke")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"));

        String ts = String.valueOf(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        String sig = signRequest("macbook-m4-max-002", ts, nonce, LICENSE_BODY);

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", "macbook-m4-max-002")
                        .header("X-Client-Cert-Serial", "91D03DD29D5274D8")
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", nonce)
                        .header("X-Signature", sig))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("REVOKED_X509_CERTIFICATE"));

        mockMvc.perform(post("/api/v1/devices/macbook-m4-max-002/restore")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void enrollNewAppleDeviceIssuesX509CertAndAuthorizesPlayback() throws Exception {
        String adminToken = loginAs("secops@sentinella.apple", "Sentinella!2026");
        String newDeviceId = "vision-pro-m5-" + UUID.randomUUID().toString().substring(0, 5);

        MvcResult enrollRes = mockMvc.perform(post("/api/v1/devices/enroll")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + newDeviceId + "\",\"platform\":\"VISIONOS\",\"modelIdentifier\":\"Reality15,1\",\"attestationLevel\":\"SECURE_ENCLAVE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.device.deviceId").value(newDeviceId))
                .andExpect(jsonPath("$.device.certSerial").isNotEmpty())
                .andExpect(jsonPath("$.certificatePem", containsString("BEGIN CERTIFICATE")))
                .andReturn();

        JsonNode enrollJson = objectMapper.readTree(enrollRes.getResponse().getContentAsString());
        String serial = enrollJson.get("device").get("certSerial").asText();

        String ts = String.valueOf(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        String sig = signRequest(newDeviceId, ts, nonce, LICENSE_BODY);

        mockMvc.perform(post("/api/v1/drm/license")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LICENSE_BODY)
                        .header("X-Device-Id", newDeviceId)
                        .header("X-Client-Cert-Serial", serial)
                        .header("X-Timestamp", ts)
                        .header("X-Nonce", nonce)
                        .header("X-Signature", sig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRANTED"));
    }

    @Test
    void dashboardAndPrometheusMetricsAreExposed() throws Exception {
        mockMvc.perform(get("/api/v1/dashboard/overview"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeDevices").isNumber())
                .andExpect(jsonPath("$.infraMode").value(containsString("standalone")));

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk());
    }
}
