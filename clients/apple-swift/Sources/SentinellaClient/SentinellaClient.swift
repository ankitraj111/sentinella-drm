import CryptoKit
import Foundation
#if canImport(Security)
import Security
#endif

public struct SentinellaConfiguration: Sendable {
    public let baseURL: URL
    public let deviceId: String
    public let certSerial: String
    public let masterSeed: String

    public init(baseURL: URL, deviceId: String, certSerial: String, masterSeed: String) {
        self.baseURL = baseURL
        self.deviceId = deviceId
        self.certSerial = certSerial
        self.masterSeed = masterSeed
    }
}

public struct FairPlayLicenseRequest: Codable, Sendable {
    public let contentId: String
    public let drmScheme: String
    public let spcPayload: String

    public init(contentId: String, drmScheme: String = "FAIRPLAY_FPS", spcPayload: String) {
        self.contentId = contentId
        self.drmScheme = drmScheme
        self.spcPayload = spcPayload
    }
}

public struct FairPlayLicenseResponse: Codable, Sendable {
    public let status: String
    public let sessionId: String
    public let drmScheme: String
    public let encryptedCkcPayload: String
    public let sessionToken: String
    public let latencyMs: Double
    public let playbackPolicy: [String: String]
}

public enum SentinellaClientError: Error, LocalizedError {
    case httpError(statusCode: Int, body: String)
    case secureEnclaveError(OSStatus)

    public var errorDescription: String? {
        switch self {
        case let .httpError(code, body):
            return "Sentinella DRM rejected request with HTTP \(code): \(body)"
        case let .secureEnclaveError(status):
            return "Secure Enclave key operation failed with OSStatus \(status)"
        }
    }
}

/// Native Apple SDK for Sentinella DRM implementing HKDF-SHA256 + HMAC-SHA256 signing
/// and Secure Enclave ECDSA P-256 key generation for FairPlay Streaming KSM requests.
public final class SentinellaClient: @unchecked Sendable {
    private let config: SentinellaConfiguration
    private let session: URLSession

    public init(config: SentinellaConfiguration, session: URLSession = .shared) {
        self.config = config
        self.session = session
    }

    /// Derives the 256-bit per-device HMAC secret matching Sentinella backend CryptoService.deriveDeviceHmacKey().
    public static func deriveDeviceHmacKey(deviceId: String, masterSeed: String) -> SymmetricKey {
        HKDF<SHA256>.deriveKey(
            inputKeyMaterial: SymmetricKey(data: Data(masterSeed.utf8)),
            salt: Data("sentinella-drm-hkdf-v1".utf8),
            info: Data("device:\(deviceId)".utf8),
            outputByteCount: 32
        )
    }

    public static func signCanonicalRequest(
        method: String,
        path: String,
        timestamp: String,
        nonce: String,
        deviceId: String,
        body: Data,
        key: SymmetricKey
    ) -> String {
        let bodyDigest = SHA256.hash(data: body)
        let bodyHashHex = bodyDigest.map { String(format: "%02x", $0) }.joined()
        let canonical = [method, path, timestamp, nonce, deviceId, bodyHashHex].joined(separator: "\n")
        let mac = HMAC<SHA256>.authenticationCode(for: Data(canonical.utf8), using: key)
        return mac.map { String(format: "%02x", $0) }.joined()
    }

    /// Requests an encrypted FairPlay CKC payload from Sentinella DRM.
    public func requestFairPlayLicense(
        contentId: String,
        spcData: Data
    ) async throws -> FairPlayLicenseResponse {
        let path = "/api/v1/drm/license"
        let url = config.baseURL.appendingPathComponent("api/v1/drm/license")
        let payload = FairPlayLicenseRequest(
            contentId: contentId,
            drmScheme: "FAIRPLAY_FPS",
            spcPayload: spcData.base64EncodedString()
        )
        let body = try JSONEncoder().encode(payload)
        let timestamp = String(Int(Date().timeIntervalSince1970))
        let nonce = UUID().uuidString

        let key = Self.deriveDeviceHmacKey(deviceId: config.deviceId, masterSeed: config.masterSeed)
        let signature = Self.signCanonicalRequest(
            method: "POST",
            path: path,
            timestamp: timestamp,
            nonce: nonce,
            deviceId: config.deviceId,
            body: body,
            key: key
        )

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(config.deviceId, forHTTPHeaderField: "X-Device-Id")
        request.setValue(config.certSerial, forHTTPHeaderField: "X-Client-Cert-Serial")
        request.setValue(timestamp, forHTTPHeaderField: "X-Timestamp")
        request.setValue(nonce, forHTTPHeaderField: "X-Nonce")
        request.setValue(signature, forHTTPHeaderField: "X-Signature")

        let (data, response) = try await session.data(for: request)
        let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 500
        guard statusCode == 200 else {
            let text = String(data: data, encoding: .utf8) ?? ""
            throw SentinellaClientError.httpError(statusCode: statusCode, body: text)
        }
        return try JSONDecoder().decode(FairPlayLicenseResponse.self, from: data)
    }

    #if canImport(Security)
    /// Generates a hardware-backed ECDSA P-256 key pair inside Apple's Secure Enclave.
    public static func generateSecureEnclaveKey(tag: String) throws -> SecKey {
        var error: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(
            kCFAllocatorDefault,
            kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            .privateKeyUsage,
            &error
        ) else {
            throw SentinellaClientError.secureEnclaveError(errSecParam)
        }

        let attributes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeySizeInBits as String: 256,
            kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
            kSecPrivateKeyAttrs as String: [
                kSecAttrIsPermanent as String: true,
                kSecAttrApplicationTag as String: Data(tag.utf8),
                kSecAttrAccessControl as String: access
            ]
        ]

        guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
            throw SentinellaClientError.secureEnclaveError(errSecInternalError)
        }
        return key
    }
    #endif
}
