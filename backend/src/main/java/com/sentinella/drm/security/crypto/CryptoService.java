package com.sentinella.drm.security.crypto;

import com.sentinella.drm.config.SentinellaProperties;
import jakarta.annotation.PostConstruct;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.asn1.x500.X500NameBuilder;
import org.bouncycastle.asn1.x500.style.BCStyle;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.params.HKDFParameters;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.openssl.PEMKeyPair;
import org.bouncycastle.openssl.PEMParser;
import org.bouncycastle.openssl.jcajce.JcaPEMKeyConverter;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayInputStream;
import java.io.StringReader;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Security;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;

@Service
public class CryptoService {

    private static final int GCM_IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;

    private final SentinellaProperties properties;
    private final SecureRandom secureRandom = new SecureRandom();
    private volatile X509Certificate rootCaCertificate;
    private volatile PrivateKey rootCaPrivateKey;

    public CryptoService(SentinellaProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void init() {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
        loadRootCaIfPresent();
    }

    private void loadRootCaIfPresent() {
        try {
            String pathStr = properties.security().rootCaPath();
            if (pathStr == null || pathStr.isBlank()) return;
            Path path = Path.of(pathStr);
            if (Files.exists(path)) {
                CertificateFactory cf = CertificateFactory.getInstance("X.509", BouncyCastleProvider.PROVIDER_NAME);
                try (var in = Files.newInputStream(path)) {
                    this.rootCaCertificate = (X509Certificate) cf.generateCertificate(in);
                }
                Path keyPath = path.resolveSibling("ca.key");
                if (Files.exists(keyPath)) {
                    String keyPem = Files.readString(keyPath, StandardCharsets.UTF_8);
                    try (PEMParser parser = new PEMParser(new StringReader(keyPem))) {
                        Object obj = parser.readObject();
                        JcaPEMKeyConverter converter = new JcaPEMKeyConverter().setProvider(BouncyCastleProvider.PROVIDER_NAME);
                        if (obj instanceof PEMKeyPair kp) {
                            this.rootCaPrivateKey = converter.getPrivateKey(kp.getPrivateKeyInfo());
                        }
                    }
                }
            }
        } catch (Exception ignored) {
            // Root CA is optional in standalone demo mode when testing header-based certs
        }
    }

    /**
     * Derives a deterministic 256-bit per-device HMAC secret using HKDF-SHA256.
     */
    public byte[] deriveDeviceHmacKey(String deviceId, String masterSeed) {
        byte[] ikm = masterSeed.getBytes(StandardCharsets.UTF_8);
        byte[] salt = "sentinella-drm-hkdf-v1".getBytes(StandardCharsets.UTF_8);
        byte[] info = ("device:" + deviceId).getBytes(StandardCharsets.UTF_8);

        HKDFBytesGenerator hkdf = new HKDFBytesGenerator(new SHA256Digest());
        hkdf.init(new HKDFParameters(ikm, salt, info));
        byte[] derived = new byte[32];
        hkdf.generateBytes(derived, 0, derived.length);
        return derived;
    }

    public String computeHmacSha256Hex(byte[] key, String canonicalPayload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] digest = mac.doFinal(canonicalPayload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC-SHA256 computation failed", e);
        }
    }

    public boolean verifyHmacConstantTime(byte[] key, String canonicalPayload, String providedHex) {
        if (providedHex == null || providedHex.isBlank()) {
            return false;
        }
        String expected = computeHmacSha256Hex(key, canonicalPayload);
        return MessageDigest.isEqual(
                expected.toLowerCase().getBytes(StandardCharsets.US_ASCII),
                providedHex.toLowerCase().getBytes(StandardCharsets.US_ASCII)
        );
    }

    public String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 failure", e);
        }
    }

    public X509Certificate parsePemCertificate(String pem) {
        try {
            CertificateFactory cf = CertificateFactory.getInstance("X.509", BouncyCastleProvider.PROVIDER_NAME);
            return (X509Certificate) cf.generateCertificate(
                    new ByteArrayInputStream(pem.getBytes(StandardCharsets.UTF_8))
            );
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid X.509 PEM certificate", e);
        }
    }

    public boolean verifyCertificateAgainstRootCa(X509Certificate cert) {
        try {
            cert.checkValidity();
            if (rootCaCertificate != null) {
                cert.verify(rootCaCertificate.getPublicKey());
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public String certificateFingerprintSha256(X509Certificate cert) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.ofDelimiter(":").withUpperCase().formatHex(md.digest(cert.getEncoded()));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to fingerprint X.509 cert", e);
        }
    }

    /**
     * Encrypts DRM content keys / FairPlay CKC payload with AES-256-GCM using BouncyCastle.
     */
    public String encryptAes256Gcm(byte[] key32Bytes, byte[] plaintext, String aad) {
        try {
            byte[] iv = new byte[GCM_IV_BYTES];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding", BouncyCastleProvider.PROVIDER_NAME);
            SecretKey keySpec = new SecretKeySpec(key32Bytes, "AES");
            cipher.init(Cipher.ENCRYPT_MODE, keySpec, new GCMParameterSpec(GCM_TAG_BITS, iv));
            if (aad != null && !aad.isBlank()) {
                cipher.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
            }
            byte[] ciphertext = cipher.doFinal(plaintext);
            byte[] combined = new byte[iv.length + ciphertext.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(ciphertext, 0, combined, iv.length, ciphertext.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception e) {
            throw new IllegalStateException("AES-256-GCM encryption failed", e);
        }
    }

    /**
     * Generates an ECDSA P-256 X.509 certificate signed by the Sentinella Root CA (when present)
     * for newly enrolled Apple devices.
     */
    public IssuedDeviceCertificate issueDeviceCertificate(String deviceId, String modelIdentifier) {
        try {
            KeyPairGenerator kpg = KeyPairGenerator.getInstance("EC", BouncyCastleProvider.PROVIDER_NAME);
            kpg.initialize(new ECGenParameterSpec("secp256r1"), secureRandom);
            KeyPair deviceKeyPair = kpg.generateKeyPair();

            BigInteger serial = new BigInteger(63, secureRandom).abs().add(BigInteger.ONE);
            Instant now = Instant.now();
            X500Name subject = new X500NameBuilder(BCStyle.INSTANCE)
                    .addRDN(BCStyle.C, "US")
                    .addRDN(BCStyle.O, "Apple Device Attestation")
                    .addRDN(BCStyle.OU, modelIdentifier)
                    .addRDN(BCStyle.CN, deviceId)
                    .build();
            X500Name issuer = rootCaCertificate != null
                    ? X500Name.getInstance(rootCaCertificate.getSubjectX500Principal().getEncoded())
                    : subject;
            PrivateKey signingKey = rootCaPrivateKey != null ? rootCaPrivateKey : deviceKeyPair.getPrivate();

            JcaX509v3CertificateBuilder builder = new JcaX509v3CertificateBuilder(
                    issuer,
                    serial,
                    Date.from(now.minusSeconds(60)),
                    Date.from(now.plusSeconds(365L * 86400L)),
                    subject,
                    deviceKeyPair.getPublic()
            );

            ContentSigner signer = new JcaContentSignerBuilder("SHA256withECDSA")
                    .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                    .build(signingKey);

            X509Certificate cert = new JcaX509CertificateConverter()
                    .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                    .getCertificate(builder.build(signer));

            String certPem = "-----BEGIN CERTIFICATE-----\n"
                    + Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII)).encodeToString(cert.getEncoded())
                    + "\n-----END CERTIFICATE-----";

            String pubPem = "-----BEGIN PUBLIC KEY-----\n"
                    + Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII)).encodeToString(deviceKeyPair.getPublic().getEncoded())
                    + "\n-----END PUBLIC KEY-----";

            return new IssuedDeviceCertificate(
                    serial.toString(16).toUpperCase(),
                    certificateFingerprintSha256(cert),
                    certPem,
                    pubPem
            );
        } catch (Exception e) {
            throw new IllegalStateException("Failed to issue X.509 device certificate", e);
        }
    }

    public record IssuedDeviceCertificate(
            String serialHex,
            String sha256Fingerprint,
            String certificatePem,
            String publicKeyPem
    ) {}
}
