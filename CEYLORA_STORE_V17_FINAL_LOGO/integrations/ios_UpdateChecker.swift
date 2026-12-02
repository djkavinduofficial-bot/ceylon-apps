// UIKit example. Call on foreground / viewDidAppear. Use a numeric CFBundleVersion.
import UIKit

@MainActor final class UpdateChecker {
    private var seen: Int? = nil
    struct Release: Decodable {
        let updateAvailable: Bool
        let code: Int?
        let version: String?
        let message: String?
        let updateUrl: String?
    }
    func check(from controller: UIViewController, base: URL, appID: String, installedCode: Int) async {
        do {
            var u = URLComponents(url: base.appendingPathComponent("api/updates/\(appID)/ios"), resolvingAgainstBaseURL: false)!
            u.queryItems = [URLQueryItem(name: "installed", value: String(installedCode))]
            guard let url = u.url else { return }
            let (data, _) = try await URLSession.shared.data(from: url)
            let r = try JSONDecoder().decode(Release.self, from: data)
            guard r.updateAvailable, let code = r.code, seen != code,
                  let path = r.updateUrl, let target = URL(string: path, relativeTo: base)?.absoluteURL,
                  controller.presentedViewController == nil else { return }
            seen = code
            let alert = UIAlertController(title: "Update available • \(r.version ?? "")", message: r.message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Later", style: .cancel))
            alert.addAction(UIAlertAction(title: "Update", style: .default) { _ in UIApplication.shared.open(target) })
            controller.present(alert, animated: true)
        } catch { /* Offline: retry on next foreground. */ }
    }
}
