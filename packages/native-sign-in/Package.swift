// swift-tools-version: 5.9
import PackageDescription

// The product's name follows from the npm name: `cap sync` derives it
let package = Package(
    name: "BiblestdyNativeSignIn",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "BiblestdyNativeSignIn", targets: ["NativeSignIn"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "NativeSignIn",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/NativeSignIn")
    ]
)
