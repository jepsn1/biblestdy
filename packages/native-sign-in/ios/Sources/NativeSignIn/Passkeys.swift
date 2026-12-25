import AuthenticationServices
import Capacitor
import Foundation

/// WebAuthn's JSON (what the API sends and checks) to and from Apple's passkey
/// requests. iOS writes `https://<rp id>` as the origin in clientDataJSON.
/// It works only for a domain in the app's associated domains
/// (App.entitlements) whose apple-app-site-association names this app.
@available(iOS 16.0, *)
enum Passkeys {
    static func registration(_ options: JSObject?) -> ASAuthorizationRequest? {
        guard let options,
              let rpID = (options["rp"] as? JSObject)?["id"] as? String,
              let user = options["user"] as? JSObject,
              let name = user["name"] as? String,
              let userID = Data(base64URL: user["id"]),
              let challenge = Data(base64URL: options["challenge"]) else { return nil }
        let request = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: rpID)
            .createCredentialRegistrationRequest(challenge: challenge, name: name, userID: userID)
        request.displayName = user["displayName"] as? String
        let selection = options["authenticatorSelection"] as? JSObject
        request.userVerificationPreference = verification(selection?["userVerification"])
        if #available(iOS 17.4, *) {
            request.excludedCredentials = descriptors(options["excludeCredentials"])
        }
        return request
    }

    static func assertion(_ options: JSObject?) -> ASAuthorizationRequest? {
        guard let options,
              let rpID = options["rpId"] as? String,
              let challenge = Data(base64URL: options["challenge"]) else { return nil }
        let request = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: rpID)
            .createCredentialAssertionRequest(challenge: challenge)
        request.userVerificationPreference = verification(options["userVerification"])
        request.allowedCredentials = descriptors(options["allowCredentials"])
        return request
    }

    static func registrationResponse(_ credential: ASAuthorizationCredential) -> JSObject? {
        guard let credential = credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration,
              let attestation = credential.rawAttestationObject else { return nil }
        return response(credential.credentialID, [
            "clientDataJSON": credential.rawClientDataJSON.base64URL,
            "attestationObject": attestation.base64URL,
            "transports": ["internal", "hybrid"]
        ])
    }

    static func assertionResponse(_ credential: ASAuthorizationCredential) -> JSObject? {
        guard let credential = credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion else { return nil }
        return response(credential.credentialID, [
            "clientDataJSON": credential.rawClientDataJSON.base64URL,
            "authenticatorData": credential.rawAuthenticatorData.base64URL,
            "signature": credential.signature.base64URL,
            "userHandle": credential.userID.base64URL
        ])
    }

    private static func response(_ id: Data, _ response: JSObject) -> JSObject {
        [
            "id": id.base64URL,
            "rawId": id.base64URL,
            "type": "public-key",
            "clientExtensionResults": JSObject(),
            "response": response
        ]
    }

    private static func verification(_ value: Any?) -> ASAuthorizationPublicKeyCredentialUserVerificationPreference {
        switch value as? String {
        case "required": return .required
        case "discouraged": return .discouraged
        default: return .preferred
        }
    }

    private static func descriptors(_ value: Any?) -> [ASAuthorizationPlatformPublicKeyCredentialDescriptor] {
        (value as? [Any] ?? []).compactMap { item in
            Data(base64URL: (item as? JSObject)?["id"])
                .map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
        }
    }
}

extension Data {
    var base64URL: String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    init?(base64URL value: Any?) {
        guard var text = value as? String else { return nil }
        text = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        text += String(repeating: "=", count: (4 - text.count % 4) % 4)
        self.init(base64Encoded: text)
    }
}
