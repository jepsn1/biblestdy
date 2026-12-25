import AuthenticationServices
import Capacitor
import Foundation

/// Sign-in the web view can't do itself: Continue with Google, Sign in with
/// Apple and passkeys. Each method hands the web code what the API checks (an
/// ID token, a passkey response) and keeps nothing. No third-party SDK: Apple's
/// AuthenticationServices only, and Google's own OAuth endpoints.
///
/// Every failure is one of `Failure`'s codes; the web adapter
/// (apps/web/app/lib/native-auth-capacitor.ts) knows them by name.
@objc(NativeSignInPlugin)
public class NativeSignInPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeSignInPlugin"
    public let jsName = "NativeSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "availability", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "google", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createPasskey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPasskey", returnType: CAPPluginReturnPromise)
    ]

    private var authorization: AuthorizationRequest?
    private var googleSignIn: GoogleSignIn?
    private var busy = false

    /// Set in Info.plist from the build setting GOOGLE_IOS_CLIENT_ID; empty in
    /// a build made without it.
    private var googleClientID: String? {
        let id = Bundle.main.object(forInfoDictionaryKey: "GoogleClientID") as? String
        return id.flatMap { $0.hasSuffix(GoogleSignIn.clientIDSuffix) ? $0 : nil }
    }

    private var window: UIWindow? { bridge?.viewController?.view.window }

    @objc func availability(_ call: CAPPluginCall) {
        var passkey = false
        if #available(iOS 16.0, *) { passkey = true }
        call.resolve(["google": googleClientID != nil, "apple": true, "passkey": passkey])
    }

    @objc func google(_ call: CAPPluginCall) {
        guard let clientID = googleClientID else { return reject(call, .unavailable) }
        let nonce = call.getString("nonce")
        start(call) { window in
            let google = GoogleSignIn(clientID: clientID)
            self.googleSignIn = google
            google.signIn(nonce: nonce, from: window) { result in
                self.googleSignIn = nil
                self.finish(call, result.map { ["idToken": $0] })
            }
        }
    }

    @objc func apple(_ call: CAPPluginCall) {
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = call.getString("nonce")
        authorize(call, request) { credential in
            guard let credential = credential as? ASAuthorizationAppleIDCredential,
                  let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) }) else {
                return nil
            }
            // Apple gives the name only the first time an account uses the app
            var result: JSObject = ["idToken": token]
            if let given = credential.fullName?.givenName { result["givenName"] = given }
            if let family = credential.fullName?.familyName { result["familyName"] = family }
            return result
        }
    }

    @objc func createPasskey(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { return reject(call, .unavailable) }
        guard let request = Passkeys.registration(call.getObject("options")) else { return reject(call, .badRequest) }
        authorize(call, request, Passkeys.registrationResponse)
    }

    @objc func getPasskey(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { return reject(call, .unavailable) }
        guard let request = Passkeys.assertion(call.getObject("options")) else { return reject(call, .badRequest) }
        authorize(call, request, Passkeys.assertionResponse)
    }

    private func authorize(
        _ call: CAPPluginCall,
        _ request: ASAuthorizationRequest,
        _ read: @escaping (ASAuthorizationCredential) -> JSObject?
    ) {
        start(call) { window in
            let authorization = AuthorizationRequest()
            self.authorization = authorization
            authorization.perform(request, in: window) { result in
                self.authorization = nil
                self.finish(call, result.flatMap { credential in
                    read(credential).map { .success($0) } ?? .failure(.failed)
                })
            }
        }
    }

    /// One sheet at a time, always on the main thread.
    private func start(_ call: CAPPluginCall, _ run: @escaping (UIWindow) -> Void) {
        DispatchQueue.main.async {
            guard !self.busy, let window = self.window else { return self.reject(call, .failed) }
            self.busy = true
            run(window)
        }
    }

    private func finish(_ call: CAPPluginCall, _ result: Result<JSObject, Failure>) {
        DispatchQueue.main.async {
            self.busy = false
            switch result {
            case .success(let value): call.resolve(value)
            case .failure(let failure): self.reject(call, failure)
            }
        }
    }

    private func reject(_ call: CAPPluginCall, _ failure: Failure) {
        call.reject(failure.message, failure.code)
    }
}

/// Why a sign-in ended without a result. Messages are for logs, never shown.
struct Failure: Error {
    let code: String
    let message: String

    static let canceled = Failure(code: "CANCELED", message: "Canceled")
    static let unavailable = Failure(code: "UNAVAILABLE", message: "Not available in this build or on this phone")
    static let badRequest = Failure(code: "FAILED", message: "Unreadable passkey options")
    static let alreadyRegistered = Failure(code: "EXISTS", message: "This phone already has a passkey for the account")
    static let failed = Failure(code: "FAILED", message: "Sign-in failed")

    static func because(_ error: Error) -> Failure {
        let error = error as NSError
        return Failure(code: "FAILED", message: "\(error.domain) \(error.code)")
    }
}

/// One ASAuthorizationController run. Held by the plugin until it answers.
final class AuthorizationRequest: NSObject, ASAuthorizationControllerDelegate,
    ASAuthorizationControllerPresentationContextProviding {
    private var window: UIWindow?
    private var controller: ASAuthorizationController?
    private var done: ((Result<ASAuthorizationCredential, Failure>) -> Void)?

    func perform(
        _ request: ASAuthorizationRequest,
        in window: UIWindow,
        done: @escaping (Result<ASAuthorizationCredential, Failure>) -> Void
    ) {
        self.window = window
        self.done = done
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        self.controller = controller
        controller.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        window ?? ASPresentationAnchor()
    }

    func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithAuthorization authorization: ASAuthorization
    ) {
        done?(.success(authorization.credential))
        done = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        done?(.failure(failure(error)))
        done = nil
    }

    private func failure(_ error: Error) -> Failure {
        guard let error = error as? ASAuthorizationError else { return .because(error) }
        if error.code == .canceled { return .canceled }
        if #available(iOS 18.0, *), error.code == .matchedExcludedCredential { return .alreadyRegistered }
        return .because(error)
    }
}
