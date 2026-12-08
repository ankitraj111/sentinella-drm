// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "SentinellaClient",
    platforms: [
        .iOS(.v16),
        .macOS(.v13),
        .tvOS(.v16),
        .visionOS(.v1)
    ],
    products: [
        .library(
            name: "SentinellaClient",
            targets: ["SentinellaClient"]
        )
    ],
    targets: [
        .target(
            name: "SentinellaClient"
        ),
        .testTarget(
            name: "SentinellaClientTests",
            dependencies: ["SentinellaClient"]
        )
    ]
)
