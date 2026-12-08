import CryptoKit
import XCTest
@testable import SentinellaClient

final class SentinellaClientTests: XCTestCase {
    func testHkdfAndHmacSignatureAreDeterministic() {
        let key = SentinellaClient.deriveDeviceHmacKey(
            deviceId: "iphone-17-pro-001",
            masterSeed: "sentinella-apple-grade-hmac-master-seed-2026"
        )
        let body = Data("{\"contentId\":\"apple-tv-4k-test\"}".utf8)
        let sig1 = SentinellaClient.signCanonicalRequest(
            method: "POST",
            path: "/api/v1/drm/license",
            timestamp: "1796653532",
            nonce: "nonce-12345678",
            deviceId: "iphone-17-pro-001",
            body: body,
            key: key
        )
        let sig2 = SentinellaClient.signCanonicalRequest(
            method: "POST",
            path: "/api/v1/drm/license",
            timestamp: "1796653532",
            nonce: "nonce-12345678",
            deviceId: "iphone-17-pro-001",
            body: body,
            key: key
        )
        XCTAssertEqual(sig1.count, 64)
        XCTAssertEqual(sig1, sig2)
    }
}
