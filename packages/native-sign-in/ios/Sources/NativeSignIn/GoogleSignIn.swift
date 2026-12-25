import AuthenticationServices
import CryptoKit
import Foundation

/// Continue with Google in the system's sign-in browser
/// (ASWebAuthenticationSession), with PKCE: Google refuses its login inside an
/// app's own web view. An iOS client has no secret, so the phone exchanges the
/// code itself and hands on the ID token only.
///
/// The way back into the app is the client id reversed, a URL scheme only this
/// session listens for: nothing to declare in Info.plist.
final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let clientIDSuffix = ".apps.googleusercontent.com"

    private let clientID: String
    private let scheme: String
    private var window: UIWindow?
    private var session: ASWebAuthenticationSession?

    init(clientID: String) {
        self.clientID = clientID
        scheme = "com.googleusercontent.apps." + clientID.dropLast(Self.clientIDSuffix.count)
    }

    private var redirectURI: String { scheme + ":/oauth2redirect" }

    func signIn(nonce: String?, from window: UIWindow, done: @escaping (Result<String, Failure>) -> Void) {
        self.window = window
        let state = Self.random()
        let verifier = Self.random()
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL

        var components = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "redirect_uri", value: redirectURI),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "prompt", value: "select_account")
        ]
        if let nonce { components.queryItems?.append(URLQueryItem(name: "nonce", value: nonce)) }

        let session = ASWebAuthenticationSession(url: components.url!, callbackURLScheme: scheme) { url, error in
            self.session = nil
            if let error {
                let canceled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                return done(.failure(canceled ? .canceled : .because(error)))
            }
            let answer = url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
            func value(_ name: String) -> String? { answer.first { $0.name == name }?.value }
            guard value("state") == state else { return done(.failure(.failed)) }
            if value("error") == "access_denied" { return done(.failure(.canceled)) }
            guard let code = value("code") else { return done(.failure(.failed)) }
            self.exchange(code: code, verifier: verifier, done: done)
        }
        session.presentationContextProvider = self
        self.session = session
        if !session.start() {
            self.session = nil
            done(.failure(.failed))
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        window ?? ASPresentationAnchor()
    }

    private func exchange(code: String, verifier: String, done: @escaping (Result<String, Failure>) -> Void) {
        var form = URLComponents()
        form.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "code", value: code),
            URLQueryItem(name: "code_verifier", value: verifier),
            URLQueryItem(name: "grant_type", value: "authorization_code"),
            URLQueryItem(name: "redirect_uri", value: redirectURI)
        ]
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        // A form reads "+" as a space, and URLComponents leaves it as it is
        request.httpBody = form.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B").data(using: .utf8)
        URLSession(configuration: .ephemeral).dataTask(with: request) { data, response, error in
            if let error { return done(.failure(.because(error))) }
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  let data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let token = json["id_token"] as? String else {
                return done(.failure(.failed))
            }
            done(.success(token))
        }.resume()
    }

    /// 32 random bytes from the system's secure generator, as text.
    private static func random() -> String {
        SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }.base64URL
    }
}
