import Capacitor
import UIKit
import UserNotifications

/// The app's web view with the app's own plugin in it. It lives here and not in
/// a package so that the native fingerprint stays what it was, and phones with
/// 1.2.0 keep getting updates (docs/MOBILE.md, "Notifications").
class AppViewController: CAPBridgeViewController {
    /// The tapped notification that started the app (SceneDelegate).
    var openedBy: UNNotificationResponse?

    override func capacitorDidLoad() {
        let push = PhonePushPlugin()
        bridge?.registerPluginInstance(push)
        if let response = openedBy {
            openedBy = nil
            push.didReceive(response: response)
        }
    }
}

/// Notifications: "your computer waits for a page". The web half is
/// apps/web/app/lib/phone-push.ts; the server's is apps/api/src/push.
///
/// Events: `tap {request}` waits until the page listens; `arrived {request}`
/// comes while the app is open.
@objc(PhonePushPlugin)
class PhonePushPlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    let identifier = "PhonePushPlugin"
    let jsName = "PhonePush"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise)
    ]

    private static let registerTimeout: TimeInterval = 20
    /// Calls to `register` that wait for Apple. Main thread only.
    private var waiting: [CAPPluginCall] = []
    /// iOS may tell of the tap that started the app twice.
    private var lastTap: String?

    override func load() {
        bridge?.notificationRouter.pushNotificationHandler = self
        let center = NotificationCenter.default
        center.addObserver(
            self,
            selector: #selector(registered(_:)),
            name: .capacitorDidRegisterForRemoteNotifications,
            object: nil
        )
        center.addObserver(
            self,
            selector: #selector(notRegistered(_:)),
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: nil
        )
    }

    // MARK: - Permission

    @objc override func checkPermissions(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let receive: String
            switch settings.authorizationStatus {
            case .notDetermined: receive = "prompt"
            case .denied: receive = "denied"
            default: receive = "granted"
            }
            call.resolve(["receive": receive])
        }
    }

    @objc override func requestPermissions(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, error in
            if let error = error {
                return call.reject(error.localizedDescription, "FAILED", error)
            }
            call.resolve(["receive": granted ? "granted" : "denied"])
        }
    }

    // MARK: - This phone's number

    /// Resolves with the number itself, not when Apple has been asked.
    @objc func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.waiting.append(call)
            UIApplication.shared.registerForRemoteNotifications()
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.registerTimeout) { [weak self] in
                guard let self = self, self.waiting.contains(where: { $0 === call }) else { return }
                self.waiting.removeAll { $0 === call }
                call.reject("Apple did not answer", "TIMEOUT")
            }
        }
    }

    @objc private func registered(_ notification: Notification) {
        guard let data = notification.object as? Data else { return notRegistered(notification) }
        let token = data.map { String(format: "%02x", $0) }.joined()
        answer { $0.resolve(["token": token]) }
    }

    @objc private func notRegistered(_ notification: Notification) {
        let error = notification.object as? Error
        answer { $0.reject(error?.localizedDescription ?? "Not registered", "FAILED", error) }
    }

    private func answer(_ each: @escaping (CAPPluginCall) -> Void) {
        DispatchQueue.main.async {
            let calls = self.waiting
            self.waiting = []
            calls.forEach(each)
        }
    }

    // MARK: - Notifications

    /// One came while the app is open: shown all the same.
    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        if let request = Self.request(in: notification) {
            notifyListeners("arrived", data: ["request": request])
        }
        return [.banner, .list, .sound]
    }

    func didReceive(response: UNNotificationResponse) {
        let notification = response.notification
        guard let request = Self.request(in: notification) else { return }
        let tap = "\(notification.request.identifier) \(notification.date.timeIntervalSince1970)"
        guard tap != lastTap else { return }
        lastTap = tap
        notifyListeners("tap", data: ["request": request], retainUntilConsumed: true)
    }

    /// The scan request's id, and nothing else of what was sent.
    private static func request(in notification: UNNotification) -> String? {
        guard let id = notification.request.content.userInfo["request"] as? String,
              UUID(uuidString: id) != nil else { return nil }
        return id
    }
}
